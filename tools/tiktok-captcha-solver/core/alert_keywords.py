"""Keyword-based TikTok LIVE warning detector (OCR text -> normalized substring match -> Telegram alert).

Read-only monitoring helper: normalizes Vietnamese accents and case, matches prioritized warning categories,
enforces per-category cooldowns, and formats Telegram alert captions. Never simulates mouse or keyboard input.
"""

from __future__ import annotations

import time
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher
from enum import Enum

MAX_OCR_EXCERPT_CHARS = 120
EXCERPT_LEAD_CHARS = 30
DEFAULT_KEYWORD_COOLDOWN_S = 60.0
FUZZY_MIN_KEYWORD_CHARS = 18
FUZZY_MATCH_RATIO = 0.85
TIME_HMS_FORMAT = "%H:%M:%S"
# Phrases printed by this tool's own UI/log so full-screen OCR never alerts on itself.
SELF_UI_PHRASES: tuple[str, ...] = (
    "tiktok captcha solver",
    "che do chi bao dong",
    "chi canh va keu khi tiktok yeu cau xac minh",
    "khong di chuot",
    "phat hien canh bao tiktok live",
    "keyword khop",
    "ocr trich xuat",
    "vui long quay lai tiktok live studio",
    "prompt_keywords",
    "alert_keywords",
    "from __future__ import",
)


class AlertCategory(str, Enum):
    IDLE_WARNING = "IDLE_WARNING"
    VERIFICATION_PROMPT = "VERIFICATION_PROMPT"
    RESTRICTION_WARNING = "RESTRICTION_WARNING"
    VIOLATION_WARNING = "VIOLATION_WARNING"


# Ordered by priority: full specific phrases avoid false positives on code or unrelated UI text.
ALERT_KEYWORDS: dict[AlertCategory, tuple[str, ...]] = {
    AlertCategory.IDLE_WARNING: (
        "chung toi da phat hien ban khong co hoat dong",
        "khong co hoat dong trong phien live",
        "phien live sap ket thuc",
        "xac nhan ban dang o day",
        "live se ket thuc sau",
        "tam dung phien live",
        "we have detected inactivity during your current live",
        "live will end in",
        "live will be paused",
        "are you still there",
    ),
    AlertCategory.VERIFICATION_PROMPT: (
        "hoan tat qua trinh xac minh",
        "keo manh ghep vao dung vi tri",
        "keo thanh truot de ghep",
        "chon 2 doi tuong co cung hinh dang",
        "complete the verification to continue",
        "drag the puzzle piece into place",
        "drag the slider to fit the puzzle",
        "select 2 objects that are the same shape",
        "click on the shapes in order",
    ),
    AlertCategory.RESTRICTION_WARNING: (
        "phien live da bi han che hien thi",
        "khong du dieu kien de duoc de xuat",
        "bi han che hien thi",
        "noi dung sao chep",
        "khong phai nguyen tac",
        "your live is not eligible for recommendation",
        "not eligible for recommendation",
        "unoriginal or reproduced content",
        "reproduced content",
        "pre-recorded or copied content",
        "live visibility restricted",
    ),
    AlertCategory.VIOLATION_WARNING: (
        "vi pham nguyen tac cong dong",
        "theo tieu chuan cong dong",
        "truy cap live studio bi dinh chi",
        "phien live da ket thuc",
        "da tat tieng phien live",
        "violates our community guidelines",
        "live studio access suspended",
        "repeated failure of our verification",
        "gifting suspended",
        "gifts are suspended",
    ),
}


@dataclass(frozen=True)
class KeywordMatch:
    category: AlertCategory
    keyword: str
    excerpt: str


def normalize_ocr_text(text: str) -> str:
    """Lowercase, strip Vietnamese accents (including d/đ), and collapse whitespace."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", text)
    ascii_chars = [
        "d" if ch in ("đ", "Đ") else ch
        for ch in decomposed
        if unicodedata.category(ch) != "Mn"
    ]
    return " ".join("".join(ascii_chars).lower().split())


def _strip_self_ui_text(normalized: str) -> str:
    cleaned = normalized
    for phrase in SELF_UI_PHRASES:
        cleaned = cleaned.replace(phrase, " ")
    return " ".join(cleaned.split())


def truncate_excerpt(text: str, focus_pos: int = 0, limit: int = MAX_OCR_EXCERPT_CHARS) -> str:
    collapsed = " ".join(text.split())
    if len(collapsed) <= limit:
        return collapsed
    start = max(0, focus_pos - EXCERPT_LEAD_CHARS)
    end = start + limit
    if end > len(collapsed):
        end = len(collapsed)
        start = max(0, end - limit)
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(collapsed) else ""
    budget = limit - len(prefix) - len(suffix)
    return f"{prefix}{collapsed[start : start + budget]}{suffix}"


def _fuzzy_window_match(normalized: str, keyword: str) -> int:
    """Return character start index of best fuzzy match (>= FUZZY_MATCH_RATIO), or -1."""
    if len(keyword) < FUZZY_MIN_KEYWORD_CHARS:
        return -1
    kw_words = keyword.split()
    text_words = normalized.split()
    span = len(kw_words)
    if span < 2 or len(text_words) < span:
        return -1
    offset = 0
    for idx in range(len(text_words) - span + 1):
        window = " ".join(text_words[idx : idx + span])
        if SequenceMatcher(None, keyword, window).ratio() >= FUZZY_MATCH_RATIO:
            return offset
        offset += len(text_words[idx]) + 1
    return -1


def match_alert_keyword(ocr_text: str) -> KeywordMatch | None:
    """Return the highest-priority AlertCategory whose keyword appears in `ocr_text`."""
    normalized = _strip_self_ui_text(normalize_ocr_text(ocr_text))
    if not normalized:
        return None
    for category, keywords in ALERT_KEYWORDS.items():
        for keyword in keywords:
            pos = normalized.find(keyword)
            if pos >= 0:
                return KeywordMatch(category=category, keyword=keyword, excerpt=truncate_excerpt(normalized, pos))
    for category, keywords in ALERT_KEYWORDS.items():
        for keyword in keywords:
            pos = _fuzzy_window_match(normalized, keyword)
            if pos >= 0:
                return KeywordMatch(category=category, keyword=keyword, excerpt=truncate_excerpt(normalized, pos))
    return None


def format_keyword_alert_message(match: KeywordMatch, now_hms: str | None = None) -> str:
    timestamp = now_hms or time.strftime(TIME_HMS_FORMAT)
    return (
        f"🚨 [{match.category.value}] Phát hiện cảnh báo TikTok LIVE!\n"
        f"⏰ Thời gian: {timestamp}\n"
        f'🔍 Keyword khớp: "{match.keyword}"\n'
        f"📝 OCR trích xuất: {match.excerpt}\n"
        "👉 Vui lòng quay lại TikTok LIVE Studio xử lý thủ công."
    )


class KeywordAlertTracker:
    """Edge-triggered tracker: only alerts when a warning newly appears on screen."""

    def __init__(self, cooldown_s: float = DEFAULT_KEYWORD_COOLDOWN_S) -> None:
        self._cooldown_s = max(0.0, cooldown_s)
        self._last_alert_time: dict[AlertCategory, float] = {}
        self._active_key: tuple[AlertCategory, str] | None = None

    def seed_baseline(self, ocr_text: str) -> None:
        """Call once on startup to ignore warnings already sitting on screen."""
        match = match_alert_keyword(ocr_text)
        self._active_key = (match.category, match.keyword) if match else None

    def should_alert(self, match: KeywordMatch | None, now: float) -> bool:
        if match is None:
            self._active_key = None
            return False

        key = (match.category, match.keyword)
        # Cảnh báo cũ vẫn đang nằm yên trên màn hình -> không bắn lại
        if key == self._active_key:
            return False

        last = self._last_alert_time.get(match.category)
        if last is not None and (now - last) < self._cooldown_s:
            # Not marked active yet: if it is still on screen once the cooldown ends, it alerts then
            return False

        self._active_key = key
        self._last_alert_time[match.category] = now
        return True

