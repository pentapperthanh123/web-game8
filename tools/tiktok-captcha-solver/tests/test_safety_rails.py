"""Guards that keep the solver from piling up wrong answers at TikTok.

- detector: real LIVE Studio frames (game preview, no captcha) are not captchas
- pipeline: a look-alike panel whose prompt is not a captcha prompt never moves the mouse
- pipeline: once the failure budget is spent auto-solving pauses (the app keeps watching) instead of retrying forever
"""

from __future__ import annotations

import threading
from unittest.mock import patch
from pathlib import Path

import cv2
import numpy as np
import pytest

from core.classifier import CaptchaClassifier
from core.detector import CaptchaDetector
from core.pipeline import CaptchaPipeline, EventKind
from core.types import CaptchaSnapshot, CaptchaType, Classification
from tests.test_slider_recovery import FixedClassifier, make_pipeline, rotate_snapshot

FIXTURE_DIR = Path(__file__).parent / "fixtures" / "not_captcha"
SCREEN_PAD_PX = 60
SCREEN_COLOR = (30, 30, 30)


@pytest.mark.parametrize("path", sorted(FIXTURE_DIR.glob("*.png")), ids=lambda path: path.stem)
def test_live_studio_game_preview_is_not_a_captcha(path: Path) -> None:
    frame = cv2.imread(str(path))
    assert frame is not None
    screen = cv2.copyMakeBorder(frame, *(SCREEN_PAD_PX,) * 4, cv2.BORDER_CONSTANT, value=SCREEN_COLOR)
    assert CaptchaDetector().detect(screen) is None


class FakeOcr:
    def __init__(self, text: str) -> None:
        self._text = text

    @property
    def is_available(self) -> bool:
        return True

    def read_text(self, image_bgr: np.ndarray) -> str:
        return self._text


def snapshot_with_header() -> CaptchaSnapshot:
    snapshot = rotate_snapshot()
    snapshot.layout.header = snapshot.layout.image.shifted(0, 0)
    return snapshot


@pytest.mark.parametrize(
    ("text", "expected"),
    [("Drag the slider to fit the puzzle", True), ("Kéo thanh trượt", True), ("Quầy pha chế · Gõ tên món", False), ("", False)],
)
def test_prompt_confirms_a_captcha(text: str, expected: bool) -> None:
    classifier = CaptchaClassifier(FakeOcr(text))  # type: ignore[arg-type]
    assert classifier.has_captcha_prompt(snapshot_with_header()) is expected


def gated_pipeline(scans: list[CaptchaSnapshot | None], prompt: str) -> tuple[CaptchaPipeline, list]:
    pipeline, events = make_pipeline(scans)
    pipeline._classifier = CaptchaClassifier(FakeOcr(prompt))  # type: ignore[arg-type]
    return pipeline, events


def test_unconfirmed_panel_never_moves_the_mouse() -> None:
    pipeline, events = gated_pipeline([snapshot_with_header()], prompt="Quầy pha chế")
    assert pipeline._handle_episode(threading.Event()) is False
    assert not any(event.kind in (EventKind.PLAN, EventKind.DETECTED) for event in events)


def test_failure_budget_pauses_solving_but_keeps_running() -> None:
    snapshot = rotate_snapshot()
    pipeline, events = make_pipeline([snapshot] * 20)  # the captcha never goes away: every drag fails
    pipeline._config.general.max_failed_episodes = 1
    pipeline._config.alert.keyword_ocr_enabled = False
    pipeline._classifier = FixedClassifier(CaptchaType.SLIDE)  # type: ignore[assignment]  # same type every scan
    stop_event = threading.Event()
    watch_calls: list[bool] = []

    def fake_watch(stop: threading.Event, is_single_pass: bool, should_return=None) -> None:
        watch_calls.append(True)
        stop_event.set()  # the app is still running and watching: end the test here

    pipeline._watch = fake_watch  # type: ignore[method-assign]
    pipeline.run(stop_event)
    assert pipeline.is_solving_paused
    assert watch_calls, "a spent budget must switch to watch-and-alarm, not end the loop"
    plans = [event for event in events if event.kind == EventKind.PLAN]
    assert len(plans) == pipeline._config.general.max_retries
    assert any(event.kind == EventKind.FAILED and "tạm ngừng tự giải" in event.message for event in events)


def test_solving_resumes_once_failures_age_out() -> None:
    pipeline, _ = make_pipeline([])
    pipeline._config.general.max_failed_episodes = 1
    now = [0.0]
    pipeline._clock = lambda: now[0]
    pipeline._count_failure()
    assert pipeline.is_solving_paused
    assert not pipeline._try_resume_solving()
    now[0] = pipeline._config.general.failure_window_s + 1.0
    assert pipeline._try_resume_solving()
    assert not pipeline.is_solving_paused


def test_aborted_episode_without_a_drag_does_not_spend_the_budget() -> None:
    pipeline, _ = make_pipeline([rotate_snapshot()], slide_distance=0.0)  # nothing solvable -> no mouse move
    assert pipeline._handle_episode(threading.Event())
    assert not pipeline.is_solving_paused


def test_rotate_guess_that_falls_back_to_slide_still_spends_the_budget() -> None:
    # FixedClassifier says rotate, FailingSolver makes it fall back to slide: the next scan reads rotate again.
    # That type flip used to count as "solved" and skip the failure budget entirely.
    pipeline, events = make_pipeline([rotate_snapshot()] * 20)
    pipeline._config.general.max_failed_episodes = 1
    assert pipeline._handle_episode(threading.Event())
    assert pipeline.is_solving_paused
    assert not any(event.kind == EventKind.SOLVED for event in events)
    plans = [event for event in events if event.kind == EventKind.PLAN]
    assert len(plans) == pipeline._config.general.max_retries


class ScriptedTypeClassifier(FixedClassifier):
    """Says a different captcha type for each picture it is shown, in script order."""

    def __init__(self, types: list[CaptchaType]) -> None:
        super().__init__(types[0])
        self._types = types
        self._seen: list[int] = []

    def classify(self, snapshot, forced=None):  # type: ignore[no-untyped-def]
        if id(snapshot) not in self._seen:
            self._seen.append(id(snapshot))
        index = min(self._seen.index(id(snapshot)), len(self._types) - 1)
        return Classification(self._types[index], 0.9, "scripted")


def test_a_different_captcha_right_after_an_answer_counts_as_solved() -> None:
    # TikTok (and the Random test page) can show a new kind of captcha right after a pass
    first, second = rotate_snapshot(), rotate_snapshot()
    pipeline, events = make_pipeline([second, None, None])
    pipeline._classifier = ScriptedTypeClassifier([CaptchaType.SLIDE, CaptchaType.ICON_CLICK])  # type: ignore[assignment]
    pipeline._solvers[CaptchaType.ICON_CLICK] = pipeline._solvers[CaptchaType.SLIDE]
    with patch("core.pipeline.send_telegram_alert") as tg_mock, patch("core.pipeline.is_telegram_configured", return_value=True):
        assert pipeline._solve_snapshot_episode(first, threading.Event())
    solved = [event for event in events if event.kind == EventKind.SOLVED]
    assert len(solved) == 2  # the slide, then the icon captcha that followed it
    assert not pipeline.is_solving_paused
    assert any("Đã giải xong" in call.args[1] for call in tg_mock.call_args_list)
