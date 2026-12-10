"""Human-like pointer motion: curved Bezier paths, minimum-jerk speed profile,
Fitts'-law timing, micro jitter, and overshoot + correction for drags.

Path generation is pure (seeded random.Random in, list of steps out) so it can be
unit tested; HumanMouse replays the steps on any MouseBackend (pyautogui or
Playwright).
"""

from __future__ import annotations

import math
import random
import time
from dataclasses import dataclass
from typing import Callable, Protocol

from core.config import MouseConfig
from core.types import Point

MIN_PATH_STEPS = 12
MAX_PATH_STEPS = 90
PIXELS_PER_STEP = 9.0
MIN_MOVE_DISTANCE_PX = 1.0

CURVE_DEVIATION_RANGE = (0.04, 0.2)  # fraction of distance, perpendicular to travel
FIRST_CONTROL_T_RANGE = (0.2, 0.4)
SECOND_CONTROL_T_RANGE = (0.6, 0.8)
FIRST_CONTROL_PULL_RANGE = (0.6, 1.0)
SECOND_CONTROL_PULL_RANGE = (0.3, 0.8)

FITTS_BASE_S = 0.16
FITTS_SLOPE_S = 0.11
FITTS_TARGET_WIDTH_PX = 24.0
DURATION_JITTER_RANGE = (0.85, 1.2)
STEP_DELAY_JITTER_RANGE = (0.8, 1.2)
MIN_SPEED_FACTOR = 0.2

JITTER_SIGMA_PX = 0.45
DRAG_CURVE_SCALE = 0.12
DRAG_WOBBLE_PX = 1.6
MIN_OVERSHOOT_DISTANCE_PX = 20.0
OVERSHOOT_PAUSE_RANGE_S = (0.06, 0.18)
CORRECTION_CURVE_SCALE = 0.05

PRE_PRESS_PAUSE_RANGE_S = (0.08, 0.2)
POST_PRESS_PAUSE_RANGE_S = (0.1, 0.25)
RELEASE_HOLD_RANGE_S = (0.1, 0.3)
# A measured drag stops part of the way (a short human-like hesitation) so the page can be grabbed and re-aimed
PROBE_FRACTION_RANGE = (0.35, 0.5)
PROBE_MIN_PX = 25.0
PROBE_SETTLE_RANGE_S = (0.12, 0.22)
CLICK_SPREAD_SIGMA_PX = 1.2
FULL_TURN_RAD = 2 * math.pi


class MouseBackend(Protocol):
    def position(self) -> Point: ...

    def move_to(self, x: float, y: float) -> None: ...

    def press(self) -> None: ...

    def release(self) -> None: ...


@dataclass(frozen=True)
class PathStep:
    x: float
    y: float
    delay_s: float


def min_jerk(progress: float) -> float:
    """Minimum-jerk position profile: slow start, fast middle, slow end."""
    return progress**3 * (10 - 15 * progress + 6 * progress * progress)


def _cubic_bezier(p0: Point, p1: Point, p2: Point, p3: Point, t: float) -> Point:
    inverse = 1 - t
    x = inverse**3 * p0[0] + 3 * inverse**2 * t * p1[0] + 3 * inverse * t**2 * p2[0] + t**3 * p3[0]
    y = inverse**3 * p0[1] + 3 * inverse**2 * t * p1[1] + 3 * inverse * t**2 * p2[1] + t**3 * p3[1]
    return (x, y)


def estimate_duration_s(distance: float, rng: random.Random, speed_factor: float) -> float:
    base = FITTS_BASE_S + FITTS_SLOPE_S * math.log2(1 + distance / FITTS_TARGET_WIDTH_PX)
    return base * rng.uniform(*DURATION_JITTER_RANGE) / max(speed_factor, MIN_SPEED_FACTOR)


def _control_point(
    start: Point,
    delta: Point,
    perpendicular: Point,
    t_range: tuple[float, float],
    pull_range: tuple[float, float],
    deviation: float,
    rng: random.Random,
) -> Point:
    along = rng.uniform(*t_range)
    pull = deviation * rng.uniform(*pull_range)
    return (
        start[0] + delta[0] * along + perpendicular[0] * pull,
        start[1] + delta[1] * along + perpendicular[1] * pull,
    )


def generate_move_path(
    start: Point,
    end: Point,
    rng: random.Random,
    speed_factor: float = 1.0,
    curve_scale: float = 1.0,
    wobble_px: float = 0.0,
) -> list[PathStep]:
    """Curved path from start to end. The last step lands exactly on end."""
    delta = (end[0] - start[0], end[1] - start[1])
    distance = math.hypot(*delta)
    if distance < MIN_MOVE_DISTANCE_PX:
        return [PathStep(end[0], end[1], 0.0)]

    step_count = int(min(MAX_PATH_STEPS, max(MIN_PATH_STEPS, distance / PIXELS_PER_STEP)))
    perpendicular = (-delta[1] / distance, delta[0] / distance)
    deviation = distance * rng.uniform(*CURVE_DEVIATION_RANGE) * curve_scale * rng.choice((-1, 1))
    control_one = _control_point(start, delta, perpendicular, FIRST_CONTROL_T_RANGE, FIRST_CONTROL_PULL_RANGE, deviation, rng)
    control_two = _control_point(start, delta, perpendicular, SECOND_CONTROL_T_RANGE, SECOND_CONTROL_PULL_RANGE, deviation, rng)

    mean_delay = estimate_duration_s(distance, rng, speed_factor) / step_count
    wobble_phase = rng.uniform(0, FULL_TURN_RAD)
    steps: list[PathStep] = []
    for index in range(1, step_count + 1):
        delay = mean_delay * rng.uniform(*STEP_DELAY_JITTER_RANGE)
        if index == step_count:
            steps.append(PathStep(end[0], end[1], delay))
            break
        progress = index / step_count
        x, y = _cubic_bezier(start, control_one, control_two, end, min_jerk(progress))
        wobble = wobble_px * math.sin(wobble_phase + FULL_TURN_RAD * progress)
        x += perpendicular[0] * wobble + rng.gauss(0, JITTER_SIGMA_PX)
        y += perpendicular[1] * wobble + rng.gauss(0, JITTER_SIGMA_PX)
        steps.append(PathStep(x, y, delay))
    return steps


def generate_drag_path(
    start: Point,
    end: Point,
    rng: random.Random,
    overshoot_range_px: tuple[float, float],
    speed_factor: float = 1.0,
) -> list[PathStep]:
    """Nearly straight drag that overshoots the target, pauses, then corrects back."""
    delta = (end[0] - start[0], end[1] - start[1])
    distance = math.hypot(*delta)
    if distance < MIN_OVERSHOOT_DISTANCE_PX:
        return generate_move_path(start, end, rng, speed_factor, DRAG_CURVE_SCALE, DRAG_WOBBLE_PX)

    overshoot = rng.uniform(*overshoot_range_px)
    overshoot_point = (end[0] + delta[0] / distance * overshoot, end[1] + delta[1] / distance * overshoot)
    main_path = generate_move_path(start, overshoot_point, rng, speed_factor, DRAG_CURVE_SCALE, DRAG_WOBBLE_PX)
    pause = PathStep(overshoot_point[0], overshoot_point[1], rng.uniform(*OVERSHOOT_PAUSE_RANGE_S))
    correction = generate_move_path(overshoot_point, end, rng, speed_factor, CORRECTION_CURVE_SCALE)
    return [*main_path, pause, *correction]


class HumanMouse:
    """Replays generated paths on a backend with human-ish pauses."""

    def __init__(
        self,
        backend: MouseBackend,
        config: MouseConfig,
        rng: random.Random | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._backend = backend
        self._config = config
        self._rng = rng or random.Random()
        self._sleep = sleep

    def _pause(self, delay_range: tuple[float, float] | list[float]) -> None:
        low, high = delay_range
        self._sleep(self._rng.uniform(low, high))

    def _follow(self, steps: list[PathStep]) -> None:
        for step in steps:
            self._backend.move_to(step.x, step.y)
            if step.delay_s > 0:
                self._sleep(step.delay_s)

    def think(self) -> None:
        self._pause(self._config.think_delay_s)

    def move(self, target: Point) -> None:
        path = generate_move_path(self._backend.position(), target, self._rng, self._config.speed_factor)
        self._follow(path)

    def click(self, target: Point) -> None:
        spread_target = (
            target[0] + self._rng.gauss(0, CLICK_SPREAD_SIGMA_PX),
            target[1] + self._rng.gauss(0, CLICK_SPREAD_SIGMA_PX),
        )
        self.move(spread_target)
        self._pause(PRE_PRESS_PAUSE_RANGE_S)
        self._backend.press()
        try:
            self._pause(self._config.click_hold_s)
        finally:  # a stop (sleep raising) must never leave the button held down
            self._backend.release()

    def click_sequence(self, targets: list[Point]) -> None:
        for target in targets:
            self.click(target)
            self._pause(self._config.between_clicks_s)

    def drag(self, start: Point, end: Point, retarget: Callable[[float], float | None] | None = None) -> None:
        """Press at start, drag to end, release.

        retarget: given how far the handle has moved so far (px, while still held), returns the total horizontal
        drag distance to aim for instead, or None to keep `end`. The drag then stops part of the way to call it.
        """
        self.move(start)
        self._pause(PRE_PRESS_PAUSE_RANGE_S)
        self._backend.press()
        try:
            self._pause(POST_PRESS_PAUSE_RANGE_S)
            low, high = self._config.overshoot_px
            leg_start = start
            probe_distance = self._probe_distance(end[0] - start[0]) if retarget is not None else None
            if retarget is not None and probe_distance is not None:
                probe = (start[0] + probe_distance, start[1])
                self._follow(generate_move_path(start, probe, self._rng, self._config.speed_factor, DRAG_CURVE_SCALE, DRAG_WOBBLE_PX))
                self._pause(PROBE_SETTLE_RANGE_S)
                leg_start = self._backend.position()
                total = retarget(leg_start[0] - start[0])
                if total is not None:
                    end = (start[0] + total, end[1])
            self._follow(generate_drag_path(leg_start, end, self._rng, (low, high), self._config.speed_factor))
            self._pause(RELEASE_HOLD_RANGE_S)
        finally:  # a stop (sleep raising) must never leave the button held down
            self._backend.release()

    def _probe_distance(self, distance: float) -> float | None:
        """Where a measured drag pauses, or None when the drag is too short to pause in it."""
        probe = distance * self._rng.uniform(*PROBE_FRACTION_RANGE)
        if probe < PROBE_MIN_PX or distance - probe < PROBE_MIN_PX:
            return None
        return probe
