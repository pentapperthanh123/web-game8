"""Captcha Simulator scenes: pure numpy/PIL models of the 4 TikTok captcha types.

Each scene owns a white "dialog" panel image (BGR) laid out like TikTok's widget
(prompt header, picture, slider or Confirm button) and its interaction state.
The window (ui/simulator_window.py) forwards mouse events in PANEL coordinates and
blits render(); the offline tests drive the very same API with real solver plans.

Grading:
- Slide:  piece left edge within ±SLIDE_TOLERANCE_PX of the gap when released.
- Rotate: inner disc within ±ROTATE_TOLERANCE_DEG of upright when released.
- 3D:     exactly the 2 same-shape objects clicked, then Confirm.
- Icon:   the 3 header glyphs clicked in order, then Confirm.
"""

from __future__ import annotations

import math
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from core.types import Box, CaptchaType, Point

# ---------- UI themes ----------
class UiTheme(str, Enum):
    LIGHT = "light"
    LIVE_DARK = "live_dark"
    WEB_LIGHT = "web_light"


@dataclass(frozen=True)
class ThemeSpec:
    panel_color: tuple[int, int, int]
    prompt_color_rgb: tuple[int, int, int]
    track_color: tuple[int, int, int]
    track_fill_color: tuple[int, int, int]
    handle_color: tuple[int, int, int]
    arrow_color: tuple[int, int, int]
    confirm_color: tuple[int, int, int]
    wide_image_box: Box
    square_image_box: Box
    full_width_confirm: bool
    has_live_header: bool
    has_footer: bool
    has_web_header: bool


# ---------- panel layout (pixels) ----------
PANEL_WIDTH_PX = 360
PANEL_HEIGHT_PX = 380
PANEL_COLOR = (255, 255, 255)
DARK_PANEL_COLOR = (43, 43, 43)
WEB_PANEL_COLOR = (246, 247, 249)
PROMPT_ORIGIN = (20, 22)
LIVE_PROMPT_ORIGIN = (20, 102)
WEB_PROMPT_ORIGIN = (20, 48)
PROMPT_FONT_PX = 15
LIVE_PROMPT_FONT_PX = 13
PROMPT_COLOR_RGB = (22, 24, 35)
DARK_PROMPT_COLOR_RGB = (235, 235, 235)
WIDE_IMAGE_BOX = Box(20, 60, 320, 200)
SQUARE_IMAGE_BOX = Box(70, 60, 220, 220)
LIVE_WIDE_IMAGE_BOX = Box(20, 126, 320, 165)
LIVE_SQUARE_IMAGE_BOX = Box(80, 108, 200, 184)
WEB_WIDE_IMAGE_BOX = Box(20, 78, 320, 188)
WEB_SQUARE_IMAGE_BOX = Box(75, 76, 210, 198)
CONTROLS_GAP_PX = 14
TRACK_WIDTH_PX = 320
TRACK_HEIGHT_PX = 36
HANDLE_WIDTH_PX = 50  # <= track height * 1.4, what core.detector.handle_from_track assumes
TRACK_COLOR = (225, 225, 225)
DARK_TRACK_COLOR = (74, 74, 74)
TRACK_FILL_COLOR = (238, 214, 180)
DARK_TRACK_FILL_COLOR = (108, 108, 108)
HANDLE_COLOR = (125, 107, 90)
DARK_HANDLE_COLOR = (235, 235, 235)
HANDLE_ARROW_COLOR = (255, 255, 255)
DARK_HANDLE_ARROW_COLOR = (43, 43, 43)
HANDLE_GRAB_SLACK_PX = 4
CONFIRM_SIZE_PX = (120, 36)
FULL_CONFIRM_HEIGHT_PX = 34
CONFIRM_COLOR = (85, 44, 254)  # TikTok red (BGR)
LIVE_CONFIRM_COLOR = (68, 42, 132)  # LIVE Studio burgundy (BGR)
CONFIRM_LABEL = "Confirm"
CONFIRM_LABEL_SCALE = 0.58
WHITE = (255, 255, 255)
ANSWER_HIGHLIGHT_COLOR = (60, 220, 90)

THEME_SPECS: dict[UiTheme, ThemeSpec] = {
    UiTheme.LIGHT: ThemeSpec(
        panel_color=PANEL_COLOR,
        prompt_color_rgb=PROMPT_COLOR_RGB,
        track_color=TRACK_COLOR,
        track_fill_color=TRACK_FILL_COLOR,
        handle_color=HANDLE_COLOR,
        arrow_color=HANDLE_ARROW_COLOR,
        confirm_color=CONFIRM_COLOR,
        wide_image_box=WIDE_IMAGE_BOX,
        square_image_box=SQUARE_IMAGE_BOX,
        full_width_confirm=False,
        has_live_header=False,
        has_footer=False,
        has_web_header=False,
    ),
    UiTheme.LIVE_DARK: ThemeSpec(
        panel_color=DARK_PANEL_COLOR,
        prompt_color_rgb=DARK_PROMPT_COLOR_RGB,
        track_color=DARK_TRACK_COLOR,
        track_fill_color=DARK_TRACK_FILL_COLOR,
        handle_color=DARK_HANDLE_COLOR,
        arrow_color=DARK_HANDLE_ARROW_COLOR,
        confirm_color=LIVE_CONFIRM_COLOR,
        wide_image_box=LIVE_WIDE_IMAGE_BOX,
        square_image_box=LIVE_SQUARE_IMAGE_BOX,
        full_width_confirm=True,
        has_live_header=True,
        has_footer=True,
        has_web_header=False,
    ),
    UiTheme.WEB_LIGHT: ThemeSpec(
        panel_color=WEB_PANEL_COLOR,
        prompt_color_rgb=PROMPT_COLOR_RGB,
        track_color=TRACK_COLOR,
        track_fill_color=TRACK_FILL_COLOR,
        handle_color=HANDLE_COLOR,
        arrow_color=HANDLE_ARROW_COLOR,
        confirm_color=CONFIRM_COLOR,
        wide_image_box=WEB_WIDE_IMAGE_BOX,
        square_image_box=WEB_SQUARE_IMAGE_BOX,
        full_width_confirm=True,
        has_live_header=False,
        has_footer=True,
        has_web_header=True,
    ),
}

# ---------- prompts (match core.classifier keywords across EN & VI) ----------
SLIDE_PROMPTS = (
    "Drag the slider to fit the puzzle",
    "Slide to complete the puzzle",
    "Drag the puzzle piece into place",
    "Kéo thanh trượt để ghép hình",
)
ROTATE_PROMPTS = (
    "Drag the slider to fit the puzzle",
    "Drag the slider to complete the puzzle",
    "Kéo thanh trượt để hoàn thành câu đố",
)
OBJECT_3D_PROMPTS = (
    "Select 2 objects that are the same shape",
    "Select two objects with the same shape",
    "Chọn 2 vật thể cùng hình dạng",
)
ICON_PROMPTS = (
    "Click on the shapes in order",
    "Click in the following order",
    "Select the shapes in order",
    "Nhấn vào biểu tượng theo thứ tự",
)
PROMPT_SLIDE = SLIDE_PROMPTS[0]
PROMPT_DARK_PRESENCE = "LIVE will end in 04:58 — Drag puzzle"
PROMPT_ROTATE = ROTATE_PROMPTS[0]
PROMPT_OBJECT_3D = OBJECT_3D_PROMPTS[0]
PROMPT_ICON = ICON_PROMPTS[0]

# ---------- grading ----------
SLIDE_TOLERANCE_PX = 8
ROTATE_TOLERANCE_DEG = 15
ROTATE_OFFSET_RANGE_DEG = (40, 320)
FULL_TURN_DEG = 360.0
HALF_TURN_DEG = 180.0

# ---------- slide (TikTok style: jigsaw piece at the picture's left edge, same-shape dark hole) ----------
SLIDE_PIECE_RATIO = 0.31  # body side / image height; one of slide_opencv.PIECE_SIZE_RATIOS
SLIDE_PIECE_START_X = 0  # TikTok draws the piece canvas from the picture's left edge
SLIDE_KNOB_RATIO = 0.17  # knob radius / body side: tabs on the top and right edges stick out
SLIDE_PIECE_MARGIN_PX = 10
SLIDE_GAP_MIN_EXTRA_PX = 14
SLIDE_GAP_DARKEN = 0.45
SLIDE_GAP_OUTLINE_ALPHA = 0.55
SLIDE_PIECE_OUTLINE_ALPHA = 0.8
SLIDE_SHADOW_OFFSET_PX = 2
SLIDE_SHADOW_BLUR_SIGMA = 2.0
SLIDE_SHADOW_ALPHA = 0.45
SLIDE_TEXTURE_SIGMA = 3.0
SLIDE_BLOB_COUNT = 5
SLIDE_BLOB_ALPHA = 0.35
PIECE_OUTLINE_PX = 2

# ---------- rotate ----------
ROTATE_DISC_RADIUS_PX = 70
ROTATE_TEXTURE_SIGMA = 12.0  # smooth picture: the ring-match compares pixels a few px apart
ROTATE_HALO_COLOR = (255, 255, 255)
ROTATE_HALO_PX = 2
ROTATE_HALO_RADIUS_EXTRA_PX = 1
ROTATE_HALO_ALPHA = 0.5  # translucent: visible edge for Hough, the texture still shows through

# ---------- click captchas ----------
CLICK_TEXTURE_SIGMA = 14.0
TEXTURE_RANGE = (40, 215)
CLICK_TEXTURE_RANGE = (70, 200)
GRID_COLUMNS = 3
GRID_ROWS = 2
CELL_JITTER_PX = 12
SHAPE_HALF_SIZE_PX = 27
SHAPE_SCALE_RANGE = (0.88, 1.1)
SHAPE_TILT_RANGE_DEG = (-14.0, 14.0)
HIT_RADIUS_FACTOR = 1.2
MAX_MARKERS = 6
MARKER_RADIUS_PX = 11
MARKER_COLOR = (200, 150, 20)
MARKER_TEXT_SCALE = 0.5
OBJECT_COUNT_RANGE = (5, 6)  # inclusive
SHADE_TOP, SHADE_SIDE, SHADE_DARK, SHADE_OUTLINE = 1.25, 1.0, 0.65, 0.4

ICON_TARGET_COUNT = 3
ICON_COUNT_RANGE = (5, 6)  # inclusive
ICON_GLYPH_PX = 40
ICON_HIT_RADIUS_PX = 26
ICON_TILT_RANGE_DEG = (-25.0, 25.0)
ICON_STROKE_PX = 2
HEADER_GLYPH_PX = 24
HEADER_GLYPH_X0 = 252
HEADER_GLYPH_STEP_PX = 32
HEADER_GLYPH_CENTER_Y = 30
SYMBOL_GLYPHS = "★♥♦♣♠☀☂☎♫✈⚑☘✿⚓☯♞"
LETTER_GLYPHS = "ABDEFGHKMNPRSTXYZ"

TEXT_FONTS = ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf")
SYMBOL_FONTS = ("seguisym.ttf", "DejaVuSans.ttf")
PALETTE_BGR = (
    (60, 76, 231),  # red
    (34, 126, 230),  # orange
    (15, 196, 241),  # yellow
    (113, 204, 46),  # green
    (219, 152, 52),  # blue
    (182, 89, 155),  # purple
    (156, 188, 26),  # teal
    (133, 80, 230),  # pink
)


@dataclass(frozen=True)
class Verdict:
    passed: bool
    message: str


# ---------- drawing helpers ----------
@lru_cache(maxsize=None)
def load_font(names: tuple[str, ...], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


@lru_cache(maxsize=1)
def glyph_alphabet() -> str:
    """Symbols when a symbol font exists, else plain letters (still distinct shapes)."""
    font = load_font(SYMBOL_FONTS, ICON_GLYPH_PX)
    return SYMBOL_GLYPHS if isinstance(font, ImageFont.FreeTypeFont) else LETTER_GLYPHS


def to_pil(image_bgr: np.ndarray) -> Image.Image:
    return Image.fromarray(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB))


def from_pil(image: Image.Image) -> np.ndarray:
    return cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)


def bgr_to_rgb(color: tuple[int, int, int]) -> tuple[int, int, int]:
    return (color[2], color[1], color[0])


def shade(color: tuple[int, int, int], factor: float) -> tuple[int, int, int]:
    return tuple(int(min(255, max(0, channel * factor))) for channel in color)  # type: ignore[return-value]


def soft_texture(rng: np.random.Generator, height: int, width: int, sigma: float, value_range: tuple[int, int]) -> np.ndarray:
    noise = rng.integers(0, 256, size=(height, width, 3), dtype=np.uint8)
    blurred = cv2.GaussianBlur(noise, (0, 0), sigma)
    return cv2.normalize(blurred, None, value_range[0], value_range[1], cv2.NORM_MINMAX)


def _pick_prompt(rng: np.random.Generator, prompts: tuple[str, ...]) -> str:
    return prompts[int(rng.integers(len(prompts)))]


def blank_panel(
    prompt: str,
    panel_color: tuple[int, int, int] = PANEL_COLOR,
    text_color_rgb: tuple[int, int, int] = PROMPT_COLOR_RGB,
    ui_theme: UiTheme = UiTheme.LIGHT,
) -> np.ndarray:
    spec = THEME_SPECS[ui_theme]
    panel = np.full((PANEL_HEIGHT_PX, PANEL_WIDTH_PX, 3), panel_color, np.uint8)
    image = to_pil(panel)
    draw = ImageDraw.Draw(image)
    if spec.has_live_header:
        draw.text((PANEL_WIDTH_PX // 2, 16), "LIVE will end in:", font=load_font(TEXT_FONTS, 12), fill=(210, 210, 210), anchor="mm")
        draw.text((PANEL_WIDTH_PX // 2, 38), "04:58", font=load_font(TEXT_FONTS, 22), fill=(255, 255, 255), anchor="mm")
        draw.text(
            (20, 62),
            "We have detected inactivity during your current LIVE.",
            font=load_font(TEXT_FONTS, 11),
            fill=(205, 205, 205),
        )
        draw.text(
            (20, 77),
            "Complete the verification to continue your current LIVE.",
            font=load_font(TEXT_FONTS, 11),
            fill=(205, 205, 205),
        )
        draw.text(LIVE_PROMPT_ORIGIN, prompt, font=load_font(TEXT_FONTS, LIVE_PROMPT_FONT_PX), fill=text_color_rgb)
    elif spec.has_web_header:
        draw.text((20, 14), "Security Check", font=load_font(TEXT_FONTS, 13), fill=(110, 115, 130))
        draw.line([(20, 36), (PANEL_WIDTH_PX - 20, 36)], fill=(224, 226, 232), width=1)
        draw.text(WEB_PROMPT_ORIGIN, prompt, font=load_font(TEXT_FONTS, PROMPT_FONT_PX), fill=text_color_rgb)
    else:
        draw.text(PROMPT_ORIGIN, prompt, font=load_font(TEXT_FONTS, PROMPT_FONT_PX), fill=text_color_rgb)

    if spec.has_footer:
        footer_color = (165, 165, 165) if ui_theme == UiTheme.LIVE_DARK else (120, 125, 138)
        draw.text((20, PANEL_HEIGHT_PX - 24), "Audio   |   Reload   |   Help", font=load_font(TEXT_FONTS, 11), fill=footer_color)
    return from_pil(image)


def paste(panel: np.ndarray, box: Box, image: np.ndarray) -> None:
    panel[box.y : box.bottom, box.x : box.right] = image


def contains(box: Box, point: Point) -> bool:
    return box.x <= point[0] < box.right and box.y <= point[1] < box.bottom


def rotate_points(points: list[tuple[float, float]], degrees: float) -> list[tuple[float, float]]:
    radians = math.radians(degrees)
    cos_a, sin_a = math.cos(radians), math.sin(radians)
    return [(x * cos_a - y * sin_a, x * sin_a + y * cos_a) for x, y in points]


def signed_angle(degrees: float) -> float:
    """Map any angle to (-180, 180]."""
    return (degrees + HALF_TURN_DEG) % FULL_TURN_DEG - HALF_TURN_DEG


# ---------- base scene ----------
class SimScene(ABC):
    kind: CaptchaType = CaptchaType.UNKNOWN

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        self._rng = rng
        self.ui_theme = ui_theme
        self.prompt_text = ""

    @property
    @abstractmethod
    def image_box(self) -> Box:
        """Where the captcha picture sits in the panel."""

    @abstractmethod
    def render(self) -> np.ndarray:
        """Current panel pixels (BGR, PANEL_HEIGHT_PX x PANEL_WIDTH_PX)."""

    def draw_answer_hint(self, panel: np.ndarray) -> None:
        """Optional green debug overlay showing the target answer."""
        return None

    def press(self, point: Point) -> Verdict | None:
        return None

    def drag(self, point: Point) -> None:
        return None

    def release(self, point: Point) -> Verdict | None:
        return None


# ---------- slider captchas ----------
class SliderScene(SimScene):
    """Slide + Rotate: drag the handle along the track, graded on release."""

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        super().__init__(rng, ui_theme)
        spec = THEME_SPECS[ui_theme]
        self._track_color = spec.track_color
        self._track_fill_color = spec.track_fill_color
        self._handle_color = spec.handle_color
        self._arrow_color = spec.arrow_color
        self.track = Box(
            (PANEL_WIDTH_PX - TRACK_WIDTH_PX) // 2, self.image_box.bottom + CONTROLS_GAP_PX, TRACK_WIDTH_PX, TRACK_HEIGHT_PX
        )
        self.offset_px = 0.0
        self._grab_dx: float | None = None

    @property
    def max_offset_px(self) -> int:
        return self.track.w - HANDLE_WIDTH_PX

    @property
    def handle(self) -> Box:
        return Box(self.track.x + int(round(self.offset_px)), self.track.y, HANDLE_WIDTH_PX, self.track.h)

    def press(self, point: Point) -> Verdict | None:
        handle = self.handle
        grab_area = Box(handle.x - HANDLE_GRAB_SLACK_PX, handle.y - HANDLE_GRAB_SLACK_PX, handle.w + 2 * HANDLE_GRAB_SLACK_PX, handle.h + 2 * HANDLE_GRAB_SLACK_PX)
        if contains(grab_area, point):
            self._grab_dx = point[0] - handle.x
        return None

    def drag(self, point: Point) -> None:
        if self._grab_dx is None:
            return
        wanted = point[0] - self._grab_dx - self.track.x
        self.offset_px = min(float(self.max_offset_px), max(0.0, wanted))

    def release(self, point: Point) -> Verdict | None:
        if self._grab_dx is None:
            return None
        self.drag(point)
        self._grab_dx = None
        return self.grade()

    @abstractmethod
    def grade(self) -> Verdict:
        """Judge the current offset."""

    @abstractmethod
    def render_image(self) -> np.ndarray:
        """The picture for the current offset (image_box sized)."""

    _track_color: tuple[int, int, int] = TRACK_COLOR
    _track_fill_color: tuple[int, int, int] = TRACK_FILL_COLOR
    _handle_color: tuple[int, int, int] = HANDLE_COLOR
    _arrow_color: tuple[int, int, int] = HANDLE_ARROW_COLOR

    def render(self) -> np.ndarray:
        panel = self._base.copy()
        paste(panel, self.image_box, self.render_image())
        track, handle = self.track, self.handle
        cv2.rectangle(panel, (track.x, track.y), (track.right - 1, track.bottom - 1), self._track_color, -1)
        if handle.x > track.x:
            cv2.rectangle(panel, (track.x, track.y), (handle.x, track.bottom - 1), self._track_fill_color, -1)
        cv2.rectangle(panel, (handle.x, handle.y), (handle.right - 1, handle.bottom - 1), self._handle_color, -1)
        mid_y = handle.y + handle.h // 2
        arrow_margin = handle.w // 4
        cv2.arrowedLine(
            panel, (handle.x + arrow_margin, mid_y), (handle.right - arrow_margin, mid_y), self._arrow_color, 2, cv2.LINE_AA, tipLength=0.4
        )
        return panel


def jigsaw_mask(body_side: int) -> tuple[np.ndarray, int]:
    """TikTok-like piece outline on its own canvas: square body plus round tabs on the top and right edges.
    Returns (mask, knob radius); the body starts at (0, knob) inside the canvas."""
    knob = max(3, int(body_side * SLIDE_KNOB_RATIO))
    mask = np.zeros((body_side + knob, body_side + knob), np.uint8)
    cv2.rectangle(mask, (0, knob), (body_side - 1, knob + body_side - 1), 255, -1)
    cv2.circle(mask, (body_side // 2, knob), knob, 255, -1, cv2.LINE_AA)  # top tab
    cv2.circle(mask, (body_side - 1, knob + body_side // 2), knob, 255, -1, cv2.LINE_AA)  # right tab
    return mask, knob


def blend_where(picture: np.ndarray, mask: np.ndarray, color: np.ndarray | tuple[int, int, int], alpha: float) -> None:
    """picture = picture * (1 - a) + color * a, with a = alpha * mask/255 (in place)."""
    weight = (mask.astype(np.float32) / 255.0 * alpha)[:, :, None]
    blended = picture.astype(np.float32) * (1 - weight) + np.asarray(color, np.float32) * weight
    picture[:] = np.clip(blended, 0, 255).astype(np.uint8)


def outline_of(mask: np.ndarray, thickness: int) -> np.ndarray:
    edge = np.zeros_like(mask)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(edge, contours, -1, 255, thickness, cv2.LINE_AA)
    return cv2.bitwise_and(edge, mask)  # inside the shape only, like a CSS inner border


class SlideScene(SliderScene):
    kind = CaptchaType.SLIDE

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        super().__init__(rng, ui_theme)
        box = self.image_box
        spec = THEME_SPECS[ui_theme]
        self.prompt_text = _pick_prompt(rng, SLIDE_PROMPTS)
        self._base = blank_panel(self.prompt_text, spec.panel_color, spec.prompt_color_rgb, ui_theme)
        self._texture = self._make_picture(box)
        self.piece_side = int(box.h * SLIDE_PIECE_RATIO)
        self._mask, knob = jigsaw_mask(self.piece_side)
        canvas_h, canvas_w = self._mask.shape
        self.piece_y = int(rng.integers(SLIDE_PIECE_MARGIN_PX, box.h - canvas_h - SLIDE_PIECE_MARGIN_PX))
        gap_min = SLIDE_PIECE_START_X + canvas_w + SLIDE_GAP_MIN_EXTRA_PX
        gap_max = min(box.w - canvas_w, SLIDE_PIECE_START_X + self.max_offset_px)
        self.gap_x = int(rng.integers(gap_min, gap_max + 1))
        gap_area = self._texture[self.piece_y : self.piece_y + canvas_h, self.gap_x : self.gap_x + canvas_w]
        self._piece = gap_area.copy()
        self._background = self._texture.copy()
        hole = self._background[self.piece_y : self.piece_y + canvas_h, self.gap_x : self.gap_x + canvas_w]
        blend_where(hole, self._mask, (0, 0, 0), 1 - SLIDE_GAP_DARKEN)
        blend_where(hole, outline_of(self._mask, 1), WHITE, SLIDE_GAP_OUTLINE_ALPHA)
        self._piece_outline = outline_of(self._mask, PIECE_OUTLINE_PX)
        self._shadow = cv2.GaussianBlur(self._mask, (0, 0), SLIDE_SHADOW_BLUR_SIGMA)

    @property
    def image_box(self) -> Box:
        return THEME_SPECS[self.ui_theme].wide_image_box

    def _make_picture(self, box: Box) -> np.ndarray:
        style = int(self._rng.integers(3))
        picture = soft_texture(self._rng, box.h, box.w, SLIDE_TEXTURE_SIGMA, TEXTURE_RANGE)
        overlay = picture.copy()
        if style == 0:
            for _ in range(SLIDE_BLOB_COUNT):
                center = (int(self._rng.integers(0, box.w)), int(self._rng.integers(0, box.h)))
                radius = int(self._rng.integers(box.h // 8, box.h // 3))
                color = PALETTE_BGR[int(self._rng.integers(len(PALETTE_BGR)))]
                cv2.circle(overlay, center, radius, color, -1, cv2.LINE_AA)
        elif style == 1:
            # Diagonal pastel stripes + circles
            step = 28
            for idx, x in enumerate(range(-box.h, box.w, step)):
                color = PALETTE_BGR[idx % len(PALETTE_BGR)]
                pts = np.array([[x, 0], [x + step // 2, 0], [x + box.h + step // 2, box.h], [x + box.h, box.h]], np.int32)
                cv2.fillPoly(overlay, [pts], color, cv2.LINE_AA)
        else:
            # Soft sky-to-horizon gradient + geometric shapes
            for y in range(box.h):
                t = y / max(1, box.h - 1)
                overlay[y, :] = (int(215 - 90 * t), int(185 - 30 * t), int(145 + 75 * t))
            for _ in range(4):
                pt1 = (int(self._rng.integers(0, box.w)), int(self._rng.integers(0, box.h)))
                pt2 = (pt1[0] + int(self._rng.integers(24, 64)), pt1[1] + int(self._rng.integers(24, 64)))
                color = PALETTE_BGR[int(self._rng.integers(len(PALETTE_BGR)))]
                cv2.rectangle(overlay, pt1, pt2, color, -1, cv2.LINE_AA)
        return cv2.addWeighted(overlay, SLIDE_BLOB_ALPHA, picture, 1 - SLIDE_BLOB_ALPHA, 0)

    def draw_answer_hint(self, panel: np.ndarray) -> None:
        box = self.image_box
        h, w = self._mask.shape
        cv2.rectangle(panel, (box.x + self.gap_x, box.y + self.piece_y), (box.x + self.gap_x + w, box.y + self.piece_y + h), ANSWER_HIGHLIGHT_COLOR, 2)

    @property
    def piece_x(self) -> float:
        return SLIDE_PIECE_START_X + self.offset_px

    @property
    def error_px(self) -> float:
        return self.piece_x - self.gap_x

    def render_image(self) -> np.ndarray:
        picture = self._background.copy()
        canvas_h, canvas_w = self._mask.shape
        left, top = int(round(self.piece_x)), self.piece_y
        width = min(canvas_w, picture.shape[1] - left)
        mask, shadow = self._mask[:, :width], self._shadow[:, :width]
        shadow_left = min(left + SLIDE_SHADOW_OFFSET_PX, picture.shape[1] - width)
        shadow_area = picture[top + SLIDE_SHADOW_OFFSET_PX : top + SLIDE_SHADOW_OFFSET_PX + canvas_h, shadow_left : shadow_left + width]
        blend_where(shadow_area, shadow[: shadow_area.shape[0]], (0, 0, 0), SLIDE_SHADOW_ALPHA)
        area = picture[top : top + canvas_h, left : left + width]
        blend_where(area, mask, self._piece[:, :width], 1.0)
        blend_where(area, self._piece_outline[:, :width], WHITE, SLIDE_PIECE_OUTLINE_ALPHA)
        return picture

    def grade(self) -> Verdict:
        error = self.error_px
        passed = abs(error) <= SLIDE_TOLERANCE_PX
        return Verdict(passed, f"Lệch {error:+.0f}px — {'PASS' if passed else 'FAIL'}")


class RotateScene(SliderScene):
    kind = CaptchaType.ROTATE

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        super().__init__(rng, ui_theme)
        box = self.image_box
        spec = THEME_SPECS[ui_theme]
        self.prompt_text = _pick_prompt(rng, ROTATE_PROMPTS)
        self._base = blank_panel(self.prompt_text, spec.panel_color, spec.prompt_color_rgb, ui_theme)
        self._texture = self._make_rotate_texture(box)
        self.offset_deg = float(rng.uniform(*ROTATE_OFFSET_RANGE_DEG))  # inner disc turned counter-clockwise by this
        self._center = (box.w / 2, box.h / 2)
        disc_radius = min(ROTATE_DISC_RADIUS_PX, int(min(box.w, box.h) * 0.34))
        self._disc_mask = np.zeros((box.h, box.w), np.uint8)
        cv2.circle(self._disc_mask, (box.w // 2, box.h // 2), disc_radius, 255, -1, cv2.LINE_AA)
        self._disc_radius = disc_radius
        self._disc_alpha = (self._disc_mask.astype(np.float32) / 255.0)[:, :, None]

    def _make_rotate_texture(self, box: Box) -> np.ndarray:
        picture = soft_texture(self._rng, box.h, box.w, ROTATE_TEXTURE_SIGMA, TEXTURE_RANGE)
        if int(self._rng.integers(2)) == 0:
            return picture
        # Add smooth directional gradient + soft radial petals so orientation is visually obvious
        overlay = picture.copy()
        cx, cy = box.w // 2, box.h // 2
        for angle_deg in range(0, 360, 45):
            rad = math.radians(angle_deg)
            px = int(cx + math.cos(rad) * (box.w * 0.32))
            py = int(cy + math.sin(rad) * (box.h * 0.32))
            color = PALETTE_BGR[(angle_deg // 45) % len(PALETTE_BGR)]
            cv2.circle(overlay, (px, py), max(14, box.w // 9), color, -1, cv2.LINE_AA)
        overlay = cv2.GaussianBlur(overlay, (0, 0), 7.0)
        return cv2.addWeighted(overlay, 0.45, picture, 0.55, 0)

    def draw_answer_hint(self, panel: np.ndarray) -> None:
        box = self.image_box
        target_x = self.track.x + int(round((self.offset_deg / FULL_TURN_DEG) * self.max_offset_px)) + HANDLE_WIDTH_PX // 2
        cv2.line(panel, (target_x, self.track.y - 4), (target_x, self.track.bottom + 4), ANSWER_HIGHLIGHT_COLOR, 2)
        cv2.circle(panel, (box.x + box.w // 2, box.y + box.h // 2), self._disc_radius, ANSWER_HIGHLIGHT_COLOR, 1, cv2.LINE_AA)

    @property
    def image_box(self) -> Box:
        return THEME_SPECS[self.ui_theme].square_image_box

    @property
    def slider_angle_deg(self) -> float:
        return self.offset_px / self.max_offset_px * FULL_TURN_DEG

    @property
    def remaining_deg(self) -> float:
        """Signed rotation still needed (clockwise positive)."""
        return signed_angle(self.offset_deg - self.slider_angle_deg)

    def render_image(self) -> np.ndarray:
        box = self.image_box
        matrix = cv2.getRotationMatrix2D(self._center, self.remaining_deg, 1.0)  # positive = counter-clockwise
        disc = cv2.warpAffine(self._texture, matrix, (box.w, box.h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        picture = (disc * self._disc_alpha + self._texture * (1 - self._disc_alpha)).astype(np.uint8)
        halo = picture.copy()
        halo_radius = self._disc_radius + ROTATE_HALO_RADIUS_EXTRA_PX
        cv2.circle(halo, (box.w // 2, box.h // 2), halo_radius, ROTATE_HALO_COLOR, ROTATE_HALO_PX, cv2.LINE_AA)
        return cv2.addWeighted(halo, ROTATE_HALO_ALPHA, picture, 1 - ROTATE_HALO_ALPHA, 0)

    def grade(self) -> Verdict:
        error = self.remaining_deg
        passed = abs(error) <= ROTATE_TOLERANCE_DEG
        return Verdict(passed, f"Sai góc {abs(error):.0f}° — {'PASS' if passed else 'FAIL'}")


# ---------- click captchas ----------
@dataclass
class Target:
    center: Point  # panel coordinates
    radius: float
    label: str


class ClickScene(SimScene):
    """3D + Icon: clicks drop numbered markers on the picture; Confirm grades them."""

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        super().__init__(rng, ui_theme)
        self.clicks: list[Point] = []
        box = self.image_box
        spec = THEME_SPECS[ui_theme]
        if spec.full_width_confirm:
            self.confirm = Box(box.x, box.bottom + CONTROLS_GAP_PX, box.w, FULL_CONFIRM_HEIGHT_PX)
        else:
            self.confirm = Box(box.right - CONFIRM_SIZE_PX[0], box.bottom + CONTROLS_GAP_PX, *CONFIRM_SIZE_PX)
        self._confirm_color = spec.confirm_color
        self.targets: list[Target] = []

    @property
    def image_box(self) -> Box:
        return THEME_SPECS[self.ui_theme].wide_image_box

    def cell_centers(self, count: int) -> list[Point]:
        """Random cells of a GRID_COLUMNS x GRID_ROWS grid, jittered, in image coordinates."""
        box = self.image_box
        cell_w, cell_h = box.w / GRID_COLUMNS, box.h / GRID_ROWS
        cells = self._rng.permutation(GRID_COLUMNS * GRID_ROWS)[:count]
        centers = []
        for cell in cells:
            row, column = divmod(int(cell), GRID_COLUMNS)
            jitter_x, jitter_y = self._rng.integers(-CELL_JITTER_PX, CELL_JITTER_PX + 1, size=2)
            centers.append(((column + 0.5) * cell_w + jitter_x, (row + 0.5) * cell_h + jitter_y))
        return centers

    def hit(self, point: Point) -> int | None:
        for index, target in enumerate(self.targets):
            if math.dist(point, target.center) <= target.radius:
                return index
        return None

    def press(self, point: Point) -> Verdict | None:
        if contains(self.confirm, point):
            return self.grade([self.hit(click) for click in self.clicks])
        if contains(self.image_box, point) and len(self.clicks) < MAX_MARKERS:
            self.clicks.append(point)
        return None

    @abstractmethod
    def grade(self, hits: list[int | None]) -> Verdict:
        """Judge the clicked targets (None = missed every target)."""

    @abstractmethod
    def solution(self) -> list[Point]:
        """Panel points that pass, in click order (used by tests)."""

    def render(self) -> np.ndarray:
        panel = self._base.copy()
        for number, (x, y) in enumerate(self.clicks, start=1):
            center = (int(x), int(y))
            cv2.circle(panel, center, MARKER_RADIUS_PX, MARKER_COLOR, -1, cv2.LINE_AA)
            cv2.circle(panel, center, MARKER_RADIUS_PX, WHITE, 2, cv2.LINE_AA)
            label = str(number)
            (text_w, text_h), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, MARKER_TEXT_SCALE, 1)
            cv2.putText(panel, label, (center[0] - text_w // 2, center[1] + text_h // 2), cv2.FONT_HERSHEY_SIMPLEX, MARKER_TEXT_SCALE, WHITE, 1, cv2.LINE_AA)
        return panel

    def _draw_confirm(self, panel: np.ndarray) -> None:
        button = self.confirm
        cv2.rectangle(panel, (button.x, button.y), (button.right - 1, button.bottom - 1), self._confirm_color, -1)
        (text_w, text_h), _ = cv2.getTextSize(CONFIRM_LABEL, cv2.FONT_HERSHEY_SIMPLEX, CONFIRM_LABEL_SCALE, 1)
        origin = (button.x + (button.w - text_w) // 2, button.y + (button.h + text_h) // 2)
        cv2.putText(panel, CONFIRM_LABEL, origin, cv2.FONT_HERSHEY_SIMPLEX, CONFIRM_LABEL_SCALE, WHITE, 1, cv2.LINE_AA)

    def draw_answer_hint(self, panel: np.ndarray) -> None:
        for order_idx, point in enumerate(self.solution(), start=1):
            center = (int(round(point[0])), int(round(point[1])))
            cv2.circle(panel, center, 16, ANSWER_HIGHLIGHT_COLOR, 2, cv2.LINE_AA)
            cv2.putText(panel, str(order_idx), (center[0] + 12, center[1] - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, ANSWER_HIGHLIGHT_COLOR, 2, cv2.LINE_AA)
        cv2.rectangle(panel, (self.confirm.x, self.confirm.y), (self.confirm.right - 1, self.confirm.bottom - 1), ANSWER_HIGHLIGHT_COLOR, 2)


# ---------- 3D shapes (pseudo-3D with flat shading) ----------
def _poly(image: np.ndarray, center: Point, points: list[tuple[float, float]], color: tuple[int, int, int], tilt: float) -> None:
    rotated = rotate_points(points, tilt)
    contour = np.array([[center[0] + x, center[1] + y] for x, y in rotated], np.int32)
    cv2.fillPoly(image, [contour], color, cv2.LINE_AA)
    cv2.polylines(image, [contour], True, shade(color, SHADE_OUTLINE), 1, cv2.LINE_AA)


def draw_cube(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    w = size * 0.87
    _poly(image, center, [(0, -size), (w, -size / 2), (0, 0), (-w, -size / 2)], shade(color, SHADE_TOP), tilt)
    _poly(image, center, [(-w, -size / 2), (0, 0), (0, size), (-w, size / 2)], shade(color, SHADE_SIDE), tilt)
    _poly(image, center, [(0, 0), (w, -size / 2), (w, size / 2), (0, size)], shade(color, SHADE_DARK), tilt)


def draw_pyramid(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    apex, left, front, right = (0, -size), (-size, 0.55 * size), (0.1 * size, 0.85 * size), (size, 0.45 * size)
    _poly(image, center, [apex, left, front], shade(color, SHADE_SIDE), tilt)
    _poly(image, center, [apex, front, right], shade(color, SHADE_DARK), tilt)


def draw_sphere(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    radius = 0.9 * size
    steps = 7
    for step in range(steps):
        fraction = step / steps
        offset = -0.35 * size * fraction
        ring_center = (int(center[0] + offset), int(center[1] + offset))
        cv2.circle(image, ring_center, int(radius * (1 - 0.8 * fraction)), shade(color, 0.6 + 0.8 * fraction), -1, cv2.LINE_AA)
    cv2.circle(image, (int(center[0]), int(center[1])), int(radius), shade(color, SHADE_OUTLINE), 1, cv2.LINE_AA)


def draw_cylinder(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    half_w, top_y, bottom_y, cap_h = 0.6 * size, -0.6 * size, 0.7 * size, 0.22 * size
    cx, cy = center
    axes = (int(half_w), int(cap_h))
    cv2.ellipse(image, (int(cx), int(cy + bottom_y)), axes, 0, 0, 360, shade(color, SHADE_DARK), -1, cv2.LINE_AA)
    _poly(image, center, [(-half_w, top_y), (0, top_y), (0, bottom_y), (-half_w, bottom_y)], shade(color, SHADE_SIDE), 0)
    _poly(image, center, [(0, top_y), (half_w, top_y), (half_w, bottom_y), (0, bottom_y)], shade(color, SHADE_DARK), 0)
    cv2.ellipse(image, (int(cx), int(cy + top_y)), axes, 0, 0, 360, shade(color, SHADE_TOP), -1, cv2.LINE_AA)
    cv2.ellipse(image, (int(cx), int(cy + top_y)), axes, 0, 0, 360, shade(color, SHADE_OUTLINE), 1, cv2.LINE_AA)


def draw_cone(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    base_y, half_w = 0.6 * size, 0.7 * size
    cx, cy = center
    cv2.ellipse(image, (int(cx), int(cy + base_y)), (int(half_w), int(0.22 * size)), 0, 0, 360, shade(color, SHADE_DARK), -1, cv2.LINE_AA)
    _poly(image, center, [(0, -size), (-half_w, base_y), (0.15 * size, base_y)], shade(color, SHADE_SIDE), tilt)
    _poly(image, center, [(0, -size), (0.15 * size, base_y), (half_w, base_y)], shade(color, SHADE_DARK), tilt)


def star_points(size: float) -> list[tuple[float, float]]:
    points = []
    for index in range(10):
        radius = size if index % 2 == 0 else 0.45 * size
        angle = math.radians(-90 + index * 36)
        points.append((radius * math.cos(angle), radius * math.sin(angle)))
    return points


def draw_star_prism(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    depth_steps = 6
    depth_px = 0.28 * size
    for step in range(depth_steps, 0, -1):
        offset = (center[0], center[1] + depth_px * step / depth_steps)
        _poly(image, offset, star_points(size * 0.95), shade(color, SHADE_DARK), tilt)
    _poly(image, center, star_points(size * 0.95), shade(color, SHADE_TOP), tilt)


def draw_hex_prism(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    points = [(size * 0.85 * math.cos(math.radians(a)), size * 0.65 * math.sin(math.radians(a))) for a in range(0, 360, 60)]
    depth_px = 0.35 * size
    for step in range(6, 0, -1):
        _poly(image, (center[0], center[1] + depth_px * step / 6), points, shade(color, SHADE_DARK), tilt)
    _poly(image, center, points, shade(color, SHADE_TOP), tilt)


def draw_diamond(image: np.ndarray, center: Point, size: float, color: tuple[int, int, int], tilt: float) -> None:
    top, left, bottom, right = (0, -size), (-0.85 * size, 0), (0, size), (0.85 * size, 0)
    mid_left, mid_right = (-0.25 * size, 0), (0.25 * size, 0)
    _poly(image, center, [top, left, mid_left], shade(color, SHADE_TOP), tilt)
    _poly(image, center, [top, mid_left, mid_right, right], shade(color, SHADE_SIDE), tilt)
    _poly(image, center, [bottom, left, mid_left], shade(color, SHADE_SIDE), tilt)
    _poly(image, center, [bottom, mid_left, right], shade(color, SHADE_DARK), tilt)


SHAPE_DRAWERS = {
    "cube": draw_cube,
    "pyramid": draw_pyramid,
    "sphere": draw_sphere,
    "cylinder": draw_cylinder,
    "cone": draw_cone,
    "star": draw_star_prism,
    "hex_prism": draw_hex_prism,
    "diamond": draw_diamond,
}


def _make_click_background(rng: np.random.Generator, box: Box) -> np.ndarray:
    """Alternate between a clean studio-gray floor (distinguishable from white panels) and soft pastel texture."""
    if int(rng.integers(2)) == 0:
        bg = np.full((box.h, box.w, 3), (212, 210, 208), np.uint8)
        for y in range(box.h):
            t = y / max(1, box.h - 1)
            bg[y, :] = (int(218 - 18 * t), int(216 - 16 * t), int(214 - 14 * t))
        return bg
    return soft_texture(rng, box.h, box.w, CLICK_TEXTURE_SIGMA, CLICK_TEXTURE_RANGE)


class Object3DScene(ClickScene):
    kind = CaptchaType.OBJECT_3D

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        super().__init__(rng, ui_theme)
        box = self.image_box
        spec = THEME_SPECS[ui_theme]
        self.prompt_text = _pick_prompt(rng, OBJECT_3D_PROMPTS)
        count = int(rng.integers(OBJECT_COUNT_RANGE[0], OBJECT_COUNT_RANGE[1] + 1))
        kinds = list(rng.permutation(list(SHAPE_DRAWERS)))
        pair_kind, others = kinds[0], kinds[1 : count - 1]
        shape_kinds = [pair_kind, pair_kind, *others]
        colors = rng.permutation(len(PALETTE_BGR))
        picture = _make_click_background(rng, box)
        order = rng.permutation(count)  # the pair ends up at random positions
        for slot, (center, shape_index) in enumerate(zip(self.cell_centers(count), order)):
            shape_kind = shape_kinds[int(shape_index)]
            size = SHAPE_HALF_SIZE_PX * float(rng.uniform(*SHAPE_SCALE_RANGE))
            color = PALETTE_BGR[int(colors[slot % len(colors)])]
            SHAPE_DRAWERS[shape_kind](picture, center, size, color, float(rng.uniform(*SHAPE_TILT_RANGE_DEG)))
            self.targets.append(Target((box.x + center[0], box.y + center[1]), size * HIT_RADIUS_FACTOR, shape_kind))
        self.pair = [index for index, target in enumerate(self.targets) if target.label == pair_kind]
        self._base = blank_panel(self.prompt_text, spec.panel_color, spec.prompt_color_rgb, ui_theme)
        paste(self._base, box, picture)
        self._draw_confirm(self._base)

    def grade(self, hits: list[int | None]) -> Verdict:
        correct = sum(1 for hit in set(hits) if hit in self.pair)
        passed = len(hits) == len(self.pair) and set(hits) == set(self.pair)
        return Verdict(passed, f"Chọn {len(hits)} điểm, đúng {correct}/{len(self.pair)} — {'PASS' if passed else 'FAIL'}")

    def solution(self) -> list[Point]:
        return [self.targets[index].center for index in self.pair]


class IconScene(ClickScene):
    kind = CaptchaType.ICON_CLICK

    def __init__(self, rng: np.random.Generator, ui_theme: UiTheme = UiTheme.LIGHT) -> None:
        super().__init__(rng, ui_theme)
        box = self.image_box
        spec = THEME_SPECS[ui_theme]
        self.prompt_text = _pick_prompt(rng, ICON_PROMPTS)
        count = int(rng.integers(ICON_COUNT_RANGE[0], ICON_COUNT_RANGE[1] + 1))
        alphabet = glyph_alphabet()
        glyphs = [alphabet[int(index)] for index in rng.permutation(len(alphabet))[:count]]
        colors = rng.permutation(len(PALETTE_BGR))
        picture = to_pil(_make_click_background(rng, box))
        for slot, (center, glyph) in enumerate(zip(self.cell_centers(count), glyphs)):
            color = bgr_to_rgb(PALETTE_BGR[int(colors[slot % len(colors)])])
            tile = render_glyph(glyph, ICON_GLYPH_PX, color, float(rng.uniform(*ICON_TILT_RANGE_DEG)))
            picture.paste(tile, (int(center[0] - tile.width / 2), int(center[1] - tile.height / 2)), tile)
            self.targets.append(Target((box.x + center[0], box.y + center[1]), ICON_HIT_RADIUS_PX, glyph))
        self.order = [int(index) for index in rng.permutation(count)[:ICON_TARGET_COUNT]]
        base = to_pil(blank_panel(self.prompt_text, spec.panel_color, spec.prompt_color_rgb, ui_theme))
        base.paste(picture, (box.x, box.y))
        header_y = box.y - 20 if ui_theme != UiTheme.LIGHT else HEADER_GLYPH_CENTER_Y
        for position, target_index in enumerate(self.order):
            header_color = bgr_to_rgb(PALETTE_BGR[(position * 3) % len(PALETTE_BGR)])
            tile = render_glyph(self.targets[target_index].label, HEADER_GLYPH_PX, header_color, 0.0, stroke_px=0)
            x = HEADER_GLYPH_X0 + position * HEADER_GLYPH_STEP_PX
            base.paste(tile, (int(x - tile.width / 2), int(header_y - tile.height / 2)), tile)
        self._base = from_pil(base)
        self._draw_confirm(self._base)

    def grade(self, hits: list[int | None]) -> Verdict:
        correct = sum(1 for hit, wanted in zip(hits, self.order) if hit == wanted)
        passed = hits == self.order
        return Verdict(passed, f"Đúng thứ tự {correct}/{len(self.order)} (đã chọn {len(hits)}) — {'PASS' if passed else 'FAIL'}")

    def solution(self) -> list[Point]:
        return [self.targets[index].center for index in self.order]


def render_glyph(glyph: str, size_px: int, color_rgb: tuple[int, int, int], tilt: float, stroke_px: int = ICON_STROKE_PX) -> Image.Image:
    tile = Image.new("RGBA", (size_px * 2, size_px * 2), (0, 0, 0, 0))
    ImageDraw.Draw(tile).text(
        (size_px, size_px),
        glyph,
        font=load_font(SYMBOL_FONTS, size_px),
        fill=(*color_rgb, 255),
        anchor="mm",
        stroke_width=stroke_px,
        stroke_fill=(255, 255, 255, 255),
    )
    return tile.rotate(tilt, resample=Image.Resampling.BICUBIC)


SCENE_CLASSES: dict[CaptchaType, type[SimScene]] = {
    CaptchaType.SLIDE: SlideScene,
    CaptchaType.ROTATE: RotateScene,
    CaptchaType.OBJECT_3D: Object3DScene,
    CaptchaType.ICON_CLICK: IconScene,
}


def create_scene(kind: CaptchaType | None, rng: np.random.Generator, ui_theme: UiTheme | None = None) -> SimScene:
    """kind=None picks one of the 4 types at random; ui_theme=None defaults to LIGHT."""
    chosen = kind if kind is not None else list(SCENE_CLASSES)[int(rng.integers(len(SCENE_CLASSES)))]
    theme = ui_theme if ui_theme is not None else UiTheme.LIGHT
    return SCENE_CLASSES[chosen](rng, theme)


class DarkPresenceScene(SlideScene):
    """Dark LIVE Studio inactivity dialog ('LIVE will end in 04:58'), detected without OCR."""

    def __init__(self, rng: np.random.Generator) -> None:
        super().__init__(rng, UiTheme.LIVE_DARK)
