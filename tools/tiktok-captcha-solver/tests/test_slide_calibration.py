"""Mid-drag calibration: the piece does not always move 1:1 with the slider handle (the test page: 0.957)."""

from __future__ import annotations

import random

import numpy as np
import pytest

from core.config import AppConfig
from core.human_mouse import HumanMouse
from core.pipeline import CaptchaPipeline, execute_plan
from core.slide_calibration import find_piece_shift, piece_per_handle_ratio
from core.types import Box, CaptchaLayout, CaptchaSnapshot, CaptchaType, DragPlan, PlanSource, SolvePlan
from drivers.base import CaptchaDriver
from tests.test_solvers import make_texture

PIECE = Box(20, 60, 44, 44)
HANDLE_START = (40.0, 250.0)
FRAME_ORIGIN = (300.0, 100.0)  # where the dialog sits in the capture


class SlidingPage:
    """A fake page: the piece follows the held handle at `ratio` piece px per handle px."""

    def __init__(self, ratio: float) -> None:
        self.ratio = ratio
        self.background = make_texture(seed=3, height=300, width=360)
        self.piece_pixels = make_texture(seed=11, height=PIECE.h, width=PIECE.w, blur_sigma=1.5)
        self.point = (0.0, 0.0)
        self.press_x: float | None = None
        self.release_x: float | None = None

    # MouseBackend, in capture coordinates
    def position(self) -> tuple[float, float]:
        return self.point

    def move_to(self, x: float, y: float) -> None:
        self.point = (x, y)

    def press(self) -> None:
        self.press_x = self.point[0]

    def release(self) -> None:
        self.release_x = self.point[0]

    def frame(self) -> np.ndarray:
        moved = 0.0 if self.press_x is None or self.release_x is not None else self.point[0] - self.press_x
        image = self.background.copy()
        x = int(round(PIECE.x + moved * self.ratio))
        image[PIECE.y : PIECE.bottom, x : x + PIECE.w] = self.piece_pixels
        return image

    def screen(self) -> np.ndarray:
        canvas = np.zeros((500, 800, 3), np.uint8)
        frame = self.frame()
        canvas[int(FRAME_ORIGIN[1]) : int(FRAME_ORIGIN[1]) + frame.shape[0], int(FRAME_ORIGIN[0]) : int(FRAME_ORIGIN[0]) + frame.shape[1]] = frame
        return canvas


class PageDriver(CaptchaDriver):
    name = "page"

    def __init__(self, page: SlidingPage) -> None:
        self._page = page

    def connect(self) -> None: ...
    def close(self) -> None: ...

    def find_captcha(self) -> CaptchaSnapshot | None:
        return None

    def mouse_backend(self):  # type: ignore[no-untyped-def]
        return self._page

    def capture_screen(self) -> np.ndarray | None:
        return self._page.screen()


def make_mouse(page: SlidingPage) -> HumanMouse:
    config = AppConfig().mouse
    config.think_delay_s = [0.0, 0.0]
    config.overshoot_px = [0.0, 0.0]
    return HumanMouse(page, config, rng=random.Random(1), sleep=lambda _s: None)


@pytest.mark.parametrize("ratio", [0.957, 1.0, 1.2])
def test_drag_measures_the_piece_ratio_and_lands_on_the_gap(ratio: float) -> None:
    page = SlidingPage(ratio)
    gap_distance = 180.0
    snapshot = CaptchaSnapshot(frame=page.frame(), origin=FRAME_ORIGIN, layout=CaptchaLayout())
    plan = SolvePlan(
        CaptchaType.SLIDE, PlanSource.LOCAL, "test",
        drag=DragPlan(start=HANDLE_START, distance=gap_distance, piece_box=PIECE, piece_distance=gap_distance),
    )
    pipeline = CaptchaPipeline(AppConfig(), PageDriver(page), lambda _event: None, solvers={})
    execute_plan(plan, snapshot, make_mouse(page), pipeline._slide_retarget(snapshot, plan))

    assert page.press_x is not None and page.release_x is not None
    piece_travel = (page.release_x - page.press_x) * ratio
    assert piece_travel == pytest.approx(gap_distance, abs=2.0)
    assert pipeline._slide_ratio_measured == pytest.approx(ratio, abs=0.02)


def test_unmeasurable_drag_keeps_the_planned_distance() -> None:
    page = SlidingPage(1.0)
    snapshot = CaptchaSnapshot(frame=page.frame(), origin=FRAME_ORIGIN, layout=CaptchaLayout())
    plan = SolvePlan(CaptchaType.SLIDE, PlanSource.LOCAL, "test", drag=DragPlan(start=HANDLE_START, distance=150.0))
    pipeline = CaptchaPipeline(AppConfig(), PageDriver(page), lambda _event: None, solvers={})
    assert pipeline._slide_retarget(snapshot, plan) is None  # no piece known: plain drag
    execute_plan(plan, snapshot, make_mouse(page), None)
    assert page.release_x is not None and page.press_x is not None
    assert page.release_x - page.press_x == pytest.approx(150.0, abs=0.01)


def test_piece_shift_rejects_a_bad_match() -> None:
    page = SlidingPage(1.0)
    before = page.frame()
    after = make_texture(seed=99, height=300, width=360)  # the piece is gone (dialog closed / redrawn)
    assert find_piece_shift(before, PIECE, after, 120.0) is None
    assert piece_per_handle_ratio(None, 60.0) is None
