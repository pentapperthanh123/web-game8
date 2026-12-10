"""Unit tests for OCR keyword matching, per-category cooldowns, and Telegram keyword alerts."""

from __future__ import annotations

import threading
from unittest.mock import patch

import numpy as np
import pytest

from core.alert_keywords import (
    ALERT_KEYWORDS,
    AlertCategory,
    KeywordAlertTracker,
    KeywordMatch,
    format_keyword_alert_message,
    match_alert_keyword,
    normalize_ocr_text,
)
from core.config import AppConfig
from core.pipeline import CaptchaPipeline
from tests.test_presence_alert import ScreenDriver, live_studio_screen


def test_normalize_ocr_text_strips_vietnamese_accents_and_case() -> None:
    raw = "  Không   có TƯƠNG tác — Phiên LIVE sắp kết thúc! Đã tắt tiếng  "
    assert normalize_ocr_text(raw) == "khong co tuong tac — phien live sap ket thuc! da tat tieng"


@pytest.mark.parametrize(
    ("text", "expected_category", "expected_keyword"),
    [
        ("Chúng tôi đã phát hiện bạn không có hoạt động trong phiên LIVE", AlertCategory.IDLE_WARNING, "chung toi da phat hien ban khong co hoat dong"),
        ("Are you still there? LIVE will end in 04:50", AlertCategory.IDLE_WARNING, "live will end in"),
        ("Vui lòng kéo mảnh ghép vào đúng vị trí để tiếp tục", AlertCategory.VERIFICATION_PROMPT, "keo manh ghep vao dung vi tri"),
        ("Drag the puzzle piece into place", AlertCategory.VERIFICATION_PROMPT, "drag the puzzle piece into place"),
        ("Phiên LIVE đã bị hạn chế hiển thị trên trang Đề xuất", AlertCategory.RESTRICTION_WARNING, "phien live da bi han che hien thi"),
        ("Your LIVE is not eligible for recommendation due to unoriginal or reproduced content", AlertCategory.RESTRICTION_WARNING, "your live is not eligible for recommendation"),
        ("Vi phạm nguyên tắc cộng đồng: truy cập LIVE Studio bị đình chỉ", AlertCategory.VIOLATION_WARNING, "vi pham nguyen tac cong dong"),
        ("LIVE Studio access suspended due to repeated failure of our verification", AlertCategory.VIOLATION_WARNING, "live studio access suspended"),
    ],
)
def test_match_alert_keyword_detects_all_categories(
    text: str, expected_category: AlertCategory, expected_keyword: str
) -> None:
    match = match_alert_keyword(text)
    assert match is not None
    assert match.category == expected_category
    assert match.keyword == expected_keyword


def test_match_alert_keyword_respects_priority_order() -> None:
    # Contains both IDLE_WARNING and RESTRICTION_WARNING: IDLE_WARNING wins
    match = match_alert_keyword("LIVE will end in 04:50 while live visibility restricted")
    assert match is not None
    assert match.category == AlertCategory.IDLE_WARNING
    assert len(ALERT_KEYWORDS) == 4


def test_format_keyword_alert_message_truncates_excerpt_to_120_chars() -> None:
    long_text = "Your LIVE is not eligible for recommendation " + ("x" * 200)
    match = match_alert_keyword(long_text)
    assert match is not None
    assert len(match.excerpt) <= 120
    formatted = format_keyword_alert_message(match, now_hms="12:34:56")
    assert "🚨 [RESTRICTION_WARNING] Phát hiện cảnh báo TikTok LIVE!" in formatted
    assert "⏰ Thời gian: 12:34:56" in formatted
    assert '🔍 Keyword khớp: "your live is not eligible for recommendation"' in formatted
    assert "👉 Vui lòng quay lại TikTok LIVE Studio xử lý thủ công." in formatted


def test_keyword_alert_tracker_edge_triggered_and_cooldown() -> None:
    tracker = KeywordAlertTracker(cooldown_s=60.0)
    idle = KeywordMatch(AlertCategory.IDLE_WARNING, "live will end in", "live will end in 04:50")
    restr = KeywordMatch(AlertCategory.RESTRICTION_WARNING, "live visibility restricted", "live visibility restricted")

    # Baseline seeds existing warning so it does not alert on startup
    tracker.seed_baseline("LIVE will end in 04:50")
    assert tracker.should_alert(idle, 100.0) is False

    # Warning disappears, then newly appears -> alerts once, ignores while staying visible
    assert tracker.should_alert(None, 105.0) is False
    assert tracker.should_alert(idle, 110.0) is True
    assert tracker.should_alert(idle, 180.0) is False

    # Different category alerts independently; same category respects 60s cooldown after disappearing
    assert tracker.should_alert(restr, 185.0) is True
    assert tracker.should_alert(None, 190.0) is False
    assert tracker.should_alert(restr, 200.0) is False
    assert tracker.should_alert(restr, 250.0) is True


def test_pipeline_watch_sends_telegram_photo_on_ocr_keyword() -> None:
    screen = live_studio_screen(with_dialog=False)
    config = AppConfig()
    config.general.sound_alert = False
    config.general.save_debug = False
    config.general.scan_interval_s = 0.0
    config.alert.keyword_scan_interval_s = 0.0
    config.alert.keyword_cooldown_s = 60.0
    driver = ScreenDriver([screen, screen])
    stop = threading.Event()
    original = driver.capture_screen

    def capture_then_stop() -> np.ndarray | None:
        frame = original()
        if not driver._screens:
            stop.set()
        return frame

    driver.capture_screen = capture_then_stop  # type: ignore[method-assign]
    pipeline = CaptchaPipeline(config, driver, lambda _: None, solvers={})
    warning_text = "Your LIVE is not eligible for recommendation"

    def read_text(_image: np.ndarray) -> str:
        # Clean first frame (the startup baseline), warning on the second: only a new warning alerts
        return warning_text if not driver._screens else ""

    with patch.object(pipeline._ocr, "read_text", side_effect=read_text):
        with patch("core.pipeline.send_telegram_alert") as tg_mock:
            pipeline.run(stop)

    assert tg_mock.call_count == 1
    assert "[RESTRICTION_WARNING]" in tg_mock.call_args.args[1]
    assert tg_mock.call_args.args[2] is screen
    assert tg_mock.call_args.kwargs["include_timestamp"] is False

