"""Slide captcha misread as rotate: the guard rails that keep it from failing silently.

- detector: an arc in the photo is not a rotate disc (the disc's edge runs all the way round)
- rotate solver: a ~0° answer is "nothing to rotate", never a 0 px drag
- pipeline: a guessed rotate that cannot be solved falls back to the slide solver
- pipeline: one empty scan after the drag is not a success (TikTok blanks the captcha while reloading)
"""

from __future__ import annotations

import threading

import cv2
import numpy as np
import pytest

from core.classifier import CONFIDENCE_VISUAL_STRONG
from core.config import AppConfig, SolverConfig
from core.detector import detect_inner_circle
from core.pipeline import AttemptOutcome, CaptchaPipeline, EventKind, PipelineEvent, slide_retry_offset
from core.types import Box, CaptchaLayout, CaptchaSnapshot, CaptchaType, Circle, Classification, DragPlan, PlanSource, SolvePlan
from drivers.base import CaptchaDriver
from solvers.base import CaptchaSolver, SolverError
from solvers.rotate_solver import RotateSolver
from tests.test_solvers import FakeApi, make_texture

WHITE = (255, 255, 255)
IMAGE_SIDE = 220
DISC_RADIUS = 70


def square_image_with(draw_arc_deg: float) -> tuple[np.ndarray, Box]:
    image = make_texture(seed=21, height=IMAGE_SIDE, width=IMAGE_SIDE)
    center = (IMAGE_SIDE // 2, IMAGE_SIDE // 2)
    cv2.ellipse(image, center, (DISC_RADIUS, DISC_RADIUS), 0, 0, draw_arc_deg, WHITE, 2)
    return image, Box(0, 0, IMAGE_SIDE, IMAGE_SIDE)


def test_full_disc_edge_is_a_rotate_circle() -> None:
    image, box = square_image_with(draw_arc_deg=360)
    circle = detect_inner_circle(image, box)
    assert circle is not None
    assert abs(circle.radius - DISC_RADIUS) <= 4


def test_short_arc_in_a_photo_is_not_a_rotate_circle() -> None:
    image, box = square_image_with(draw_arc_deg=80)
    assert detect_inner_circle(image, box) is None


def rotate_snapshot() -> CaptchaSnapshot:
    layout = CaptchaLayout(
        image=Box(40, 20, IMAGE_SIDE, IMAGE_SIDE), slider_track=Box(10, 250, 280, 40), slider_handle=Box(10, 250, 56, 40)
    )
    layout.inner_circle = Circle(150, 130, 60)
    return CaptchaSnapshot(frame=np.full((320, 300, 3), 255, np.uint8), origin=(0.0, 0.0), layout=layout)


@pytest.mark.parametrize("angle", [0.0, 359.0, 1.5])
def test_rotate_solver_refuses_an_upright_answer(angle: float) -> None:
    solver = RotateSolver(SolverConfig(rotate_local_enabled=False), FakeApi(angle=angle))
    with pytest.raises(SolverError):
        solver.solve(rotate_snapshot())


# ---------------------------------------------------------------- pipeline
class NoMouse:
    def __init__(self) -> None:
        self._point = (0.0, 0.0)

    def position(self) -> tuple[float, float]:
        return self._point

    def move_to(self, x: float, y: float) -> None:
        self._point = (x, y)

    def press(self) -> None: ...

    def release(self) -> None: ...


class ScriptedDriver(CaptchaDriver):
    """find_captcha answers from a script; None = no captcha on screen."""

    name = "scripted"

    def __init__(self, scans: list[CaptchaSnapshot | None]) -> None:
        self._scans = list(scans)

    def connect(self) -> None: ...
    def close(self) -> None: ...

    def find_captcha(self) -> CaptchaSnapshot | None:
        return self._scans.pop(0) if self._scans else None

    def mouse_backend(self) -> MouseBackend:
        return NoMouse()


class FixedClassifier:
    def __init__(self, captcha_type: CaptchaType) -> None:
        self._captcha_type = captcha_type

    def classify(self, snapshot: CaptchaSnapshot, forced: CaptchaType | None = None) -> Classification:
        return Classification(self._captcha_type, CONFIDENCE_VISUAL_STRONG, "slider found; inner circle found")

    can_read_prompt = True

    def has_captcha_prompt(self, snapshot: CaptchaSnapshot) -> bool:
        return True


class FailingSolver(CaptchaSolver):
    captcha_type = CaptchaType.ROTATE

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        raise SolverError("API trả góc 0.0°")


class DragSolver(CaptchaSolver):
    captcha_type = CaptchaType.SLIDE

    def __init__(self, distance: float) -> None:
        super().__init__(SolverConfig(), None)
        self._distance = distance

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        return SolvePlan(self.captcha_type, PlanSource.LOCAL, "test", drag=DragPlan(start=(20.0, 270.0), distance=self._distance))


def make_pipeline(
    scans: list[CaptchaSnapshot | None], slide_distance: float = 150.0
) -> tuple[CaptchaPipeline, list[PipelineEvent]]:
    config = AppConfig()
    config.general.verify_delay_s = 0.0
    config.general.verify_confirm_s = 0.0
    config.general.cooldown_after_fail_s = 0.0
    config.general.save_debug = False
    config.general.sound_alert = False
    config.general.alert_only = False  # these tests drive the solving loop
    config.mouse.think_delay_s = [0.0, 0.0]
    events: list[PipelineEvent] = []
    solvers = {
        CaptchaType.ROTATE: FailingSolver(SolverConfig(), None),
        CaptchaType.SLIDE: DragSolver(slide_distance),
    }
    pipeline = CaptchaPipeline(
        config, ScriptedDriver(scans), events.append, classifier=FixedClassifier(CaptchaType.ROTATE), solvers=solvers  # type: ignore[arg-type]
    )
    pipeline._stop_event = threading.Event()
    return pipeline, events


def test_unsolvable_guessed_rotate_falls_back_to_slide() -> None:
    pipeline, events = make_pipeline([])
    outcome, captcha_type = pipeline._attempt(rotate_snapshot(), attempt=1)
    assert outcome == AttemptOutcome.EXECUTED
    assert captcha_type == CaptchaType.SLIDE
    assert any(event.kind == EventKind.PLAN and event.captcha_type == CaptchaType.SLIDE for event in events)


def test_zero_pixel_drag_is_never_executed() -> None:
    pipeline, events = make_pipeline([], slide_distance=0.0)
    outcome, _ = pipeline._attempt(rotate_snapshot(), attempt=1)
    assert outcome == AttemptOutcome.ABORTED
    assert not any(event.kind == EventKind.PLAN for event in events)


def test_one_empty_scan_while_tiktok_reloads_is_not_a_success() -> None:
    snapshot = rotate_snapshot()
    # attempt 1 -> empty scan (reloading) -> captcha back -> attempt 2 -> gone twice = solved
    pipeline, events = make_pipeline([snapshot, None, snapshot, None, None])
    assert pipeline._handle_episode(threading.Event())
    kinds = [event.kind for event in events]
    assert EventKind.RETRY in kinds
    assert kinds.count(EventKind.SOLVED) == 1
    assert kinds.index(EventKind.RETRY) < kinds.index(EventKind.SOLVED)


# ---------------------------------------------------------------- overlays that are not captchas
def test_wide_input_box_beside_a_picture_is_not_a_slider() -> None:
    """A remote-desktop chat panel over LIVE Studio: picture on the left, a text box to its right, lower down."""
    from core.detector import CaptchaDetector

    panel = np.full((470, 520, 3), 255, np.uint8)
    panel[150:410, 10:250] = make_texture(seed=4, height=260, width=240)
    cv2.circle(panel, (130, 260), 90, WHITE, 3)  # a round window drawn in the picture
    cv2.rectangle(panel, (262, 412), (508, 436), (200, 120, 0), 2)  # chat input box, right of the picture
    screen = np.full((700, 900, 3), 30, np.uint8)
    screen[100:570, 200:720] = panel
    assert CaptchaDetector().detect(screen) is None


@pytest.mark.parametrize(("attempt", "expected"), [(1, 0.0), (2, -5.0), (3, 5.0), (4, -10.0), (5, 10.0)])
def test_slide_retry_nudges_left_then_right(attempt: int, expected: float) -> None:
    assert slide_retry_offset(attempt, 5.0) == expected


def test_slide_retries_drag_a_little_shorter_then_longer() -> None:
    snapshot = rotate_snapshot()
    pipeline, events = make_pipeline([snapshot] * 10)  # every drag misses
    pipeline._classifier = FixedClassifier(CaptchaType.SLIDE)  # type: ignore[assignment]
    pipeline._solve_snapshot_episode(snapshot, threading.Event())
    plans = [event.message for event in events if event.kind == EventKind.PLAN]
    assert len(plans) == pipeline._config.general.max_retries
    assert "nhích" not in plans[0]
    assert "nhích -5px" in plans[1]
    assert "nhích +5px" in plans[2]
