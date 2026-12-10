"""Alert-only mode: LIVE Studio's dark "detected inactivity" dialog raises an alarm and never moves the mouse."""

from __future__ import annotations

import threading
from pathlib import Path

import cv2
import numpy as np
import pytest

from unittest.mock import MagicMock, patch

from core.config import AlertConfig, AppConfig
from core.pipeline import ALERT_CLOSED_MESSAGE, ALERT_MESSAGE, CaptchaPipeline, EventKind, PipelineEvent
from core.detector import analyze_layout
from core.presence_check import find_presence_check
from core.telegram_alert import deliver, is_telegram_configured, resolve_credentials
from drivers.base import CaptchaDriver
from tests.test_solvers import make_texture
from ui.simulator_scenes import DarkPresenceScene

SCREEN_SIZE = (900, 1500)  # height, width: a LIVE Studio window
APP_GRAY = 24
DIALOG = (560, 170, 380, 470)  # x, y, w, h
DIALOG_GRAY = 52
FIXTURE_DIR = Path(__file__).parent / "fixtures" / "not_captcha"
LIVE_DIALOG_DIR = Path(__file__).parent / "fixtures" / "live_dialog"


def live_studio_screen(with_dialog: bool) -> np.ndarray:
    screen = np.full((*SCREEN_SIZE, 3), APP_GRAY, np.uint8)
    screen[60:860, 380:1120] = make_texture(seed=7, height=800, width=740)  # stream preview
    screen[120:200, 20:340] = (60, 60, 60)  # a sidebar card
    if with_dialog:
        x, y, w, h = DIALOG
        screen[y : y + h, x : x + w] = DIALOG_GRAY
        cv2.putText(screen, "LIVE will end in", (x + 110, y + 40), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (230, 230, 230), 1)
        cv2.putText(screen, "03:50", (x + 140, y + 90), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (240, 240, 240), 2)
        screen[y + 200 : y + 370, x + 20 : x + w - 20] = make_texture(seed=8, height=170, width=w - 40)
        screen[y + 385 : y + 425, x + 20 : x + w - 20] = (78, 78, 78)  # slider track
        screen[y + 385 : y + 425, x + 20 : x + 76] = (235, 235, 235)  # handle
    return screen


def test_dark_presence_simulator_scene_is_detected_without_ocr() -> None:
    scene = DarkPresenceScene(np.random.default_rng(1))
    screen = np.full((*SCREEN_SIZE, 3), APP_GRAY, np.uint8)
    panel = scene.render()
    screen[120 : 120 + panel.shape[0], 300 : 300 + panel.shape[1]] = panel
    detected = find_presence_check(screen)
    assert detected is not None
    assert abs(detected.x - 300) <= 4 and abs(detected.y - 120) <= 4


def test_dark_inactivity_dialog_is_found() -> None:
    panel = find_presence_check(live_studio_screen(with_dialog=True))
    assert panel is not None
    x, y, w, h = DIALOG
    assert abs(panel.x - x) <= 4 and abs(panel.y - y) <= 4 and abs(panel.w - w) <= 8


def test_dark_icon_order_dialog_with_navy_picture_is_found() -> None:
    # Real LIVE Studio capture: the navy icon canvas sits only ~17 grey levels off the #262626 dialog
    screen = cv2.imread(str(LIVE_DIALOG_DIR / "icon_order_dark.png"))
    assert screen is not None
    panel = find_presence_check(screen)
    assert panel is not None
    layout = analyze_layout(panel.crop(screen))
    assert layout.image is not None and layout.confirm_button is not None
    assert layout.image.w > 300 and layout.image.h > 180  # the whole canvas, not one icon in it


def test_dialog_inside_a_dark_backdrop_keeps_its_slider() -> None:
    # The page round the dialog (backdrop + drop shadow) forms a bigger flat panel holding the dialog: picking
    # it made the slider touch the panel edge, pass for a Confirm button, and the slide solver found no slider.
    screen = cv2.imread(str(LIVE_DIALOG_DIR / "slide_with_backdrop.png"))
    assert screen is not None
    panel = find_presence_check(screen)
    assert panel is not None
    assert panel.w < 400 and panel.h < 600
    layout = analyze_layout(panel.crop(screen))
    assert layout.slider_track is not None and layout.slider_handle is not None


def test_plain_live_studio_raises_no_alarm() -> None:
    assert find_presence_check(live_studio_screen(with_dialog=False)) is None


@pytest.mark.parametrize("path", sorted(FIXTURE_DIR.glob("*.png")), ids=lambda path: path.stem)
def test_game_preview_is_not_a_verification(path: Path) -> None:
    frame = cv2.imread(str(path))
    screen = cv2.copyMakeBorder(frame, 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=(APP_GRAY,) * 3)
    assert find_presence_check(screen) is None


class ScreenDriver(CaptchaDriver):
    name = "screen"

    def __init__(self, screens: list[np.ndarray]) -> None:
        self._screens = list(screens)

    def connect(self) -> None: ...
    def close(self) -> None: ...

    def capture_screen(self) -> np.ndarray | None:
        return self._screens.pop(0) if self._screens else None

    def find_captcha(self):  # type: ignore[no-untyped-def]
        return None

    def mouse_backend(self):  # type: ignore[no-untyped-def]
        raise AssertionError("alert-only mode must never ask for the mouse")


def watch(screens: list[np.ndarray]) -> list[PipelineEvent]:
    config = AppConfig()
    config.general.sound_alert = False
    config.general.save_debug = False
    config.general.scan_interval_s = 0.0
    events: list[PipelineEvent] = []
    stop = threading.Event()
    driver = ScreenDriver(screens)
    original = driver.capture_screen

    def capture_then_stop() -> np.ndarray | None:
        screen = original()
        if not driver._screens:
            stop.set()
        return screen

    driver.capture_screen = capture_then_stop  # type: ignore[method-assign]
    CaptchaPipeline(config, driver, events.append, solvers={}).run(stop)
    return events


def test_alert_only_alarms_once_per_appearance_and_reports_close() -> None:
    shown, empty = live_studio_screen(True), live_studio_screen(False)
    events = watch([empty, shown, shown, empty])
    kinds = [event.kind for event in events]
    assert kinds.count(EventKind.DETECTED) == 1
    assert kinds.count(EventKind.FAILED) == 1  # repeat_s (30s) not reached between scans
    assert kinds.count(EventKind.SOLVED) == 1
    assert not any(event.kind == EventKind.PLAN for event in events)


def test_telegram_credentials_fall_back_to_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "env-token")
    monkeypatch.setenv("TELEGRAM_CHAT_ID", "999999")
    cfg = AlertConfig()
    assert resolve_credentials(cfg) == ("env-token", "999999")
    assert is_telegram_configured(cfg)


def test_telegram_deliver_sends_photo_on_frame_and_falls_back_to_text() -> None:
    cfg = AlertConfig(telegram_bot_token="bot-tok", telegram_chat_id="12345")
    frame = live_studio_screen(True)[170:640, 560:940]
    ok_resp = MagicMock(ok=True)
    with patch("core.telegram_alert.requests.post", return_value=ok_resp) as post:
        assert deliver(cfg, ALERT_MESSAGE, frame) is True
        assert "/botbot-tok/sendPhoto" in post.call_args.args[0]
        assert post.call_args.kwargs["data"]["chat_id"] == "12345"

    fail_resp = MagicMock(ok=False)
    with patch("core.telegram_alert.requests.post", side_effect=[fail_resp, ok_resp]) as post:
        assert deliver(cfg, ALERT_MESSAGE, frame) is True
        assert post.call_count == 2
        assert "/botbot-tok/sendMessage" in post.call_args_list[1].args[0]


def test_watch_triggers_telegram_on_appearance_and_close() -> None:
    shown, empty = live_studio_screen(True), live_studio_screen(False)
    config = AppConfig()
    config.general.sound_alert = False
    config.general.save_debug = False
    config.general.scan_interval_s = 0.0
    driver = ScreenDriver([empty, shown, shown, empty])
    stop = threading.Event()
    original = driver.capture_screen

    def capture_then_stop() -> np.ndarray | None:
        screen = original()
        if not driver._screens:
            stop.set()
        return screen

    driver.capture_screen = capture_then_stop  # type: ignore[method-assign]
    with patch("core.pipeline.send_telegram_alert") as tg_mock:
        CaptchaPipeline(config, driver, lambda _: None, solvers={}).run(stop)

    assert tg_mock.call_count == 2
    assert tg_mock.call_args_list[0].args[1].startswith(ALERT_MESSAGE)
    assert "📐 Vị trí: x=560, y=170" in tg_mock.call_args_list[0].args[1]
    assert tg_mock.call_args_list[0].args[2] is not None  # annotated snapshot attached on first detection
    assert tg_mock.call_args_list[1].args[1] == ALERT_CLOSED_MESSAGE
