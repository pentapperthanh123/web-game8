"""Decide which of the 4 TikTok captcha types a snapshot shows.

Priority: forced type (settings) > DOM hint (web) > prompt keywords (DOM text or
OCR) > visual cues. Slide and rotate share the same prompt ("Drag the slider to
fit the puzzle"), so the slider family is always split visually: a square image
or a detected inner circle means rotate.
"""

from __future__ import annotations

from enum import Enum
import re
import unicodedata

import cv2
import numpy as np

from core.detector import ROTATE_IMAGE_ASPECT_RANGE
from core.ocr import OptionalOcr
from core.types import CaptchaLayout, CaptchaSnapshot, CaptchaType, Classification


class PromptFamily(str, Enum):
    ROTATE = "rotate"
    SLIDER = "slider"
    OBJECT_3D = "object3d"
    ICON = "icon"
    NONE = "none"


# Checked in this order: ROTATE before SLIDER ("drag the slider to rotate"); 3D before ICON.
PROMPT_KEYWORDS: tuple[tuple[PromptFamily, tuple[str, ...]], ...] = (
    (
        PromptFamily.ROTATE,
        ("rotate", "xoay hình", "xoay tròn", "旋转"),
    ),
    (
        PromptFamily.SLIDER,
        (
            "drag the slider",
            "fit the puzzle",
            "drag the puzzle",
            "complete the puzzle",
            "kéo thanh trượt",
            "kéo mảnh ghép",
            "ghép hình",
            "hoàn thành câu đố",
            "拖动滑块",
            "拼图",
        ),
    ),
    (
        PromptFamily.OBJECT_3D,
        ("same shape", "2 objects", "two objects", "cùng hình dạng", "2 đối tượng", "hai đối tượng", "2 vật thể", "相同形状"),
    ),
    (
        PromptFamily.ICON,
        ("in order", "click on", "which of these", "select the", "theo thứ tự", "nhấp vào", "nhấn vào", "依次点击"),
    ),
)
# LIVE Studio dark inactivity modals carry these header lines above the puzzle prompt.
VERIFICATION_HEADER_HINTS: tuple[str, ...] = (
    "live will end",
    "detected inactivity",
    "complete the verification",
    "khong co hoat dong",
    "hoan tat qua trinh xac minh",
    "xac minh de tiep tuc",
)

CONFIDENCE_FORCED = 1.0
CONFIDENCE_DOM_HINT = 0.95
CONFIDENCE_TEXT = 0.85
CONFIDENCE_VISUAL_STRONG = 0.8
CONFIDENCE_VISUAL_WEAK = 0.6

HEADER_SATURATION_MIN = 90
HEADER_ICON_MIN_AREA_PX = 30
ICON_HEADER_MIN_BLOBS = 2
DARK_PANEL_MEAN_MAX = 110.0
COUNTDOWN_PATTERN = re.compile(r"\b\d{2}:\d{2}\b")


def _fold_ocr_text(text: str) -> str:
    """Lowercase and strip accents/common WinRT OCR diacritic misreads (đ->d, ä/å->a, ö->o, ü->u)."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    without_marks = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return without_marks.replace("đ", "d")


def match_prompt_family(text: str) -> PromptFamily:
    normalized = text.lower()
    folded = _fold_ocr_text(text)
    for family, keywords in PROMPT_KEYWORDS:
        if any(keyword in normalized or _fold_ocr_text(keyword) in folded for keyword in keywords):
            return family
    return PromptFamily.NONE


def count_colored_blobs(region_bgr: np.ndarray) -> int:
    """Icon prompts embed small coloured glyphs in the header; 3D prompts are plain text."""
    if region_bgr.size == 0:
        return 0
    saturation = cv2.cvtColor(region_bgr, cv2.COLOR_BGR2HSV)[:, :, 1]
    mask = np.where(saturation >= HEADER_SATURATION_MIN, 255, 0).astype(np.uint8)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    return sum(1 for contour in contours if cv2.contourArea(contour) >= HEADER_ICON_MIN_AREA_PX)


def classify_slider_family(layout: CaptchaLayout, reason_prefix: str) -> Classification:
    image = layout.image
    if layout.inner_circle is not None:
        return Classification(CaptchaType.ROTATE, CONFIDENCE_VISUAL_STRONG, f"{reason_prefix}; inner circle found")
    if image is not None and ROTATE_IMAGE_ASPECT_RANGE[0] <= image.aspect <= ROTATE_IMAGE_ASPECT_RANGE[1]:
        return Classification(CaptchaType.ROTATE, CONFIDENCE_VISUAL_WEAK, f"{reason_prefix}; square image")
    return Classification(CaptchaType.SLIDE, CONFIDENCE_VISUAL_STRONG, f"{reason_prefix}; wide image")


def classify_click_family(snapshot: CaptchaSnapshot) -> Classification:
    header = snapshot.layout.header
    blob_count = count_colored_blobs(header.crop(snapshot.frame)) if header else 0
    if blob_count >= ICON_HEADER_MIN_BLOBS:
        return Classification(CaptchaType.ICON_CLICK, CONFIDENCE_VISUAL_WEAK, f"{blob_count} coloured icons in prompt")
    return Classification(CaptchaType.OBJECT_3D, CONFIDENCE_VISUAL_WEAK, "confirm button, plain-text prompt")


TEXT_FAMILY_TO_TYPE: dict[PromptFamily, CaptchaType] = {
    PromptFamily.ROTATE: CaptchaType.ROTATE,
    PromptFamily.OBJECT_3D: CaptchaType.OBJECT_3D,
    PromptFamily.ICON: CaptchaType.ICON_CLICK,
}


class CaptchaClassifier:
    def __init__(self, ocr: OptionalOcr | None = None) -> None:
        self._ocr = ocr

    def _read_prompt(self, snapshot: CaptchaSnapshot) -> str:
        """DOM text first; OCR the header otherwise and cache it for the icon solver."""
        if snapshot.prompt_text or self._ocr is None or snapshot.layout.header is None:
            return snapshot.prompt_text
        snapshot.prompt_text = self._ocr.read_text(snapshot.layout.header.crop(snapshot.frame))
        return snapshot.prompt_text

    @property
    def can_read_prompt(self) -> bool:
        """Desktop needs OCR to read the prompt; without it has_captcha_prompt is only true for DOM snapshots."""
        return self._ocr is not None and self._ocr.is_available

    def has_captcha_prompt(self, snapshot: CaptchaSnapshot) -> bool:
        """True when the snapshot carries a DOM captcha hint or its prompt reads like a TikTok captcha."""
        if snapshot.type_hint is not None:
            return True
        prompt = self._read_prompt(snapshot)
        if match_prompt_family(prompt) != PromptFamily.NONE:
            return True
        folded = _fold_ocr_text(prompt)
        if any(hint in folded for hint in VERIFICATION_HEADER_HINTS):
            return True
        # Dark LIVE Studio verification modals always carry a bold MM:SS countdown above the puzzle.
        is_dark = float(cv2.cvtColor(snapshot.frame, cv2.COLOR_BGR2GRAY).mean()) < DARK_PANEL_MEAN_MAX
        return is_dark and bool(COUNTDOWN_PATTERN.search(prompt))

    def classify(self, snapshot: CaptchaSnapshot, forced: CaptchaType | None = None) -> Classification:
        if forced is not None:
            return Classification(forced, CONFIDENCE_FORCED, "forced in settings")
        if snapshot.type_hint is not None:
            return Classification(snapshot.type_hint, CONFIDENCE_DOM_HINT, "DOM element hint")

        family = match_prompt_family(self._read_prompt(snapshot))
        if family == PromptFamily.SLIDER:
            return classify_slider_family(snapshot.layout, "prompt asks to drag")
        if family in TEXT_FAMILY_TO_TYPE:
            return Classification(TEXT_FAMILY_TO_TYPE[family], CONFIDENCE_TEXT, f"prompt keywords ({family.value})")
        if snapshot.layout.has_slider:
            return classify_slider_family(snapshot.layout, "slider found")
        if snapshot.layout.confirm_button is not None:
            return classify_click_family(snapshot)
        return Classification(CaptchaType.UNKNOWN, 0.0, "no slider, no confirm button")
