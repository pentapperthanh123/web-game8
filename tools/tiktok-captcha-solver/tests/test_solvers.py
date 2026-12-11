"""Offline tests: synthetic captchas only (no screen, no network, no browser).

Covers the local OpenCV slide solver (screenshot + DOM modes), the rotate ring
matcher, the detector + classifier on fake dialogs for all 4 types, solver
plans with a fake API, the human-mouse trajectories and config round-trips.
"""

from __future__ import annotations

import random

import cv2
import numpy as np
import pytest

from core.classifier import CaptchaClassifier, PromptFamily, match_prompt_family
from core.config import AppConfig, MouseConfig, SolverConfig
from core.detector import CaptchaDetector
from core.human_mouse import HumanMouse, generate_drag_path, generate_move_path, min_jerk
from core.tiktok_link import ConnectionState, ServerStatus, clean_username, parse_live_check, parse_server_status
from core.types import Box, CaptchaLayout, CaptchaSnapshot, CaptchaType, Circle, Point
from solvers.api_client import CaptchaApiProvider, IconRequest
from solvers.base import SolverError
from solvers.icon_click_solver import IconClickSolver
from solvers.object3d_solver import Object3DSolver
from solvers.rotate_solver import RotateSolver, compute_rotate_drag_distance, estimate_rotation_angle
from solvers.slide_opencv import SlideSolver, find_slide_distance_in_screenshot, match_piece_on_background

WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
TIKTOK_RED = (85, 44, 254)
DISTANCE_TOLERANCE_PX = 3
ANGLE_TOLERANCE_DEG = 3


# ---------------------------------------------------------------- fixtures
def make_texture(seed: int, height: int, width: int, blur_sigma: float = 3.0) -> np.ndarray:
    generator = np.random.default_rng(seed)
    noise = generator.integers(0, 256, size=(height, width, 3), dtype=np.uint8)
    blurred = cv2.GaussianBlur(noise, (0, 0), blur_sigma)
    return cv2.normalize(blurred, None, 20, 220, cv2.NORM_MINMAX)


def make_slide_screenshot(gap_x: int, piece_x: int, piece_y: int, side: int) -> np.ndarray:
    background = make_texture(seed=7, height=200, width=340)
    patch = background[piece_y : piece_y + side, gap_x : gap_x + side].copy()
    screenshot = background.copy()
    screenshot[piece_y : piece_y + side, gap_x : gap_x + side] = (patch * 0.45).astype(np.uint8)
    screenshot[piece_y : piece_y + side, piece_x : piece_x + side] = patch
    cv2.rectangle(screenshot, (piece_x, piece_y), (piece_x + side - 1, piece_y + side - 1), WHITE, 2)
    return screenshot


def circular_difference(first: float, second: float) -> float:
    difference = abs(first - second) % 360
    return min(difference, 360 - difference)


class FakeApi(CaptchaApiProvider):
    supported_types = frozenset({CaptchaType.SLIDE, CaptchaType.ROTATE, CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK})

    def __init__(self, points: list[Point] | None = None, angle: float = 0.0, image_relative: bool = False) -> None:
        self.name = "fake"
        self._points = points or []
        self._angle = angle
        self._image_relative = image_relative  # answer like SadCaptcha (image crop) instead of on the frame
        self.received_challenge = ""

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        return 0.5

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        return self._angle

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        return self._points

    def solve_icon(self, request: IconRequest) -> list[Point]:
        self.received_challenge = request.challenge
        if self._image_relative:
            return request.image_to_frame(self._points)
        return self._points


# ---------------------------------------------------------------- slide
def test_screenshot_slide_finds_darkened_gap() -> None:
    screenshot = make_slide_screenshot(gap_x=210, piece_x=3, piece_y=70, side=62)
    match = find_slide_distance_in_screenshot(screenshot)
    assert match is not None
    assert abs(match.distance_px - (210 - 3)) <= DISTANCE_TOLERANCE_PX
    assert match.confidence > 0.8


def test_dom_piece_outline_matches_gap() -> None:
    side, gap_x, gap_y = 60, 180, 60
    background = make_texture(seed=11, height=200, width=340)
    mask = np.zeros((side, side), np.uint8)
    cv2.rectangle(mask, (4, 4), (side - 14, side - 5), 255, -1)
    cv2.circle(mask, (side - 12, side // 2), 9, 255, -1)

    piece = np.zeros((side, side, 4), np.uint8)
    piece[:, :, :3] = background[gap_y : gap_y + side, gap_x : gap_x + side]
    piece[:, :, 3] = mask

    with_gap = background.copy()
    region = with_gap[gap_y : gap_y + side, gap_x : gap_x + side]
    region[mask > 0] = (region[mask > 0] * 0.4).astype(np.uint8)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(region, contours, -1, WHITE, 1)

    match = match_piece_on_background(with_gap, piece)
    assert match is not None
    assert abs(match.distance_px - gap_x) <= DISTANCE_TOLERANCE_PX


def test_slide_solver_plans_drag_from_handle() -> None:
    frame = np.full((320, 380, 3), 255, np.uint8)
    image_box = Box(20, 40, 340, 200)
    frame[image_box.y : image_box.bottom, image_box.x : image_box.right] = make_slide_screenshot(210, 3, 70, 62)
    handle = Box(20, 260, 50, 40)
    layout = CaptchaLayout(image=image_box, slider_track=Box(20, 260, 340, 40), slider_handle=handle)
    snapshot = CaptchaSnapshot(frame=frame, origin=(0.0, 0.0), layout=layout)

    plan = SlideSolver(SolverConfig(slide_ratio=1.0), api=None).solve(snapshot)
    assert plan.drag is not None
    assert plan.drag.start == handle.center
    assert abs(plan.drag.distance - 207) <= DISTANCE_TOLERANCE_PX


# ---------------------------------------------------------------- rotate
def test_rotate_ring_match_recovers_angle() -> None:
    image = make_texture(seed=3, height=220, width=220, blur_sigma=5.0)
    center, radius, rotated_by = (110.0, 110.0), 60, 70.0
    matrix = cv2.getRotationMatrix2D(center, rotated_by, 1.0)  # counter-clockwise on screen
    rotated = cv2.warpAffine(image, matrix, (220, 220), borderMode=cv2.BORDER_REFLECT)
    disc = np.zeros((220, 220), np.uint8)
    cv2.circle(disc, (110, 110), radius, 255, -1)
    composite = image.copy()
    composite[disc > 0] = rotated[disc > 0]

    angle, confidence = estimate_rotation_angle(composite, Circle(center[0], center[1], radius))
    assert circular_difference(angle, rotated_by) <= ANGLE_TOLERANCE_DEG
    assert confidence >= SolverConfig().rotate_local_min_confidence


def test_rotate_distance_formula() -> None:
    assert compute_rotate_drag_distance(90, travel_px=240) == pytest.approx(60)
    assert compute_rotate_drag_distance(450, travel_px=240) == pytest.approx(60)


def test_rotate_solver_uses_api_angle() -> None:
    frame = np.full((320, 300, 3), 255, np.uint8)
    track, handle = Box(10, 250, 280, 40), Box(10, 250, 56, 40)
    layout = CaptchaLayout(image=Box(40, 20, 220, 220), slider_track=track, slider_handle=handle)
    layout.inner_circle = Circle(150, 130, 60)
    snapshot = CaptchaSnapshot(frame=frame, origin=(0.0, 0.0), layout=layout)
    plan = RotateSolver(SolverConfig(), FakeApi(angle=180)).solve(snapshot)
    assert plan.drag is not None
    assert plan.drag.distance == pytest.approx((280 - 56) / 2)


# ---------------------------------------------------------------- detector + classifier
def build_dialog(kind: CaptchaType) -> np.ndarray:
    dialog = np.full((400, 360, 3), 255, np.uint8)
    is_rotate = kind == CaptchaType.ROTATE
    image_box = Box(70, 60, 220, 220) if is_rotate else Box(20, 60, 320, 200)
    texture = make_texture(seed=5, height=image_box.h, width=image_box.w)
    if is_rotate:
        cv2.circle(texture, (110, 110), 70, WHITE, 2)
    dialog[image_box.y : image_box.bottom, image_box.x : image_box.right] = texture
    cv2.putText(dialog, "Verify to continue", (20, 35), cv2.FONT_HERSHEY_SIMPLEX, 0.6, BLACK, 1)

    controls_top = image_box.bottom + 20
    if kind in (CaptchaType.SLIDE, CaptchaType.ROTATE):
        cv2.rectangle(dialog, (20, controls_top), (339, controls_top + 39), (225, 225, 225), -1)
        cv2.rectangle(dialog, (20, controls_top), (75, controls_top + 39), (120, 120, 120), -1)
        return dialog
    if kind == CaptchaType.ICON_CLICK:
        for index, color in enumerate(((0, 170, 255), (255, 120, 0), (0, 200, 0))):
            cv2.circle(dialog, (250 + index * 30, 30), 9, color, -1)
    cv2.rectangle(dialog, (220, controls_top + 40), (339, controls_top + 79), TIKTOK_RED, -1)
    cv2.putText(dialog, "Confirm", (240, controls_top + 66), cv2.FONT_HERSHEY_SIMPLEX, 0.6, WHITE, 1)
    return dialog


def place_on_screen(dialog: np.ndarray, left: int = 260, top: int = 150) -> np.ndarray:
    screen = np.full((700, 900, 3), 30, np.uint8)
    screen[top : top + dialog.shape[0], left : left + dialog.shape[1]] = dialog
    return screen


@pytest.mark.parametrize(
    "kind", [CaptchaType.SLIDE, CaptchaType.ROTATE, CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK]
)
def test_detector_and_classifier_on_synthetic_dialogs(kind: CaptchaType) -> None:
    screen = place_on_screen(build_dialog(kind))
    detected = CaptchaDetector().detect(screen)
    assert detected is not None, "dialog not detected"
    dialog_box, layout = detected
    assert abs(dialog_box.x - 260) <= 2 and abs(dialog_box.y - 150) <= 2

    snapshot = CaptchaSnapshot(frame=dialog_box.crop(screen).copy(), origin=(260.0, 150.0), layout=layout)
    classification = CaptchaClassifier().classify(snapshot)
    assert classification.captcha_type == kind, classification.reason


def test_detector_ignores_screen_without_captcha() -> None:
    screen = np.full((700, 900, 3), 30, np.uint8)
    cv2.rectangle(screen, (100, 100), (500, 400), (255, 255, 255), -1)  # blank white panel
    assert CaptchaDetector().detect(screen) is None


@pytest.mark.parametrize(
    ("text", "family"),
    [
        ("Drag the slider to fit the puzzle", PromptFamily.SLIDER),
        ("Kéo thanh trượt để ghép hình", PromptFamily.SLIDER),
        ("Slide to complete the puzzle", PromptFamily.SLIDER),
        ("Select 2 objects that are the same shape", PromptFamily.OBJECT_3D),
        ("Chọn 2 đối tượng có cùng hình dạng", PromptFamily.OBJECT_3D),
        ("Click on the shapes in order", PromptFamily.ICON),
        ("Nhấp vào các biểu tượng theo thứ tự", PromptFamily.ICON),
        ("Hello", PromptFamily.NONE),
    ],
)
def test_prompt_keywords(text: str, family: PromptFamily) -> None:
    assert match_prompt_family(text) == family


def test_classifier_priority_forced_and_dom_hint() -> None:
    snapshot = CaptchaSnapshot(frame=np.zeros((10, 10, 3), np.uint8), origin=(0, 0), layout=CaptchaLayout())
    snapshot.type_hint = CaptchaType.ROTATE
    classifier = CaptchaClassifier()
    assert classifier.classify(snapshot).captcha_type == CaptchaType.ROTATE
    assert classifier.classify(snapshot, forced=CaptchaType.SLIDE).captcha_type == CaptchaType.SLIDE


# ---------------------------------------------------------------- click solvers
def click_snapshot(prompt: str = "") -> CaptchaSnapshot:
    layout = CaptchaLayout(image=Box(20, 60, 320, 200), confirm_button=Box(220, 300, 120, 40))
    return CaptchaSnapshot(frame=np.full((360, 360, 3), 255, np.uint8), origin=(100.0, 50.0), layout=layout, prompt_text=prompt)


def test_object3d_solver_maps_points_into_image_box() -> None:
    plan = Object3DSolver(SolverConfig(), FakeApi(points=[(0.25, 0.5), (0.75, 0.5)])).solve(click_snapshot())
    assert plan.clicks == [(100.0, 160.0), (260.0, 160.0)]
    assert plan.confirm == (280.0, 320.0)


def test_object3d_solver_requires_api() -> None:
    with pytest.raises(SolverError):
        Object3DSolver(SolverConfig(), api=None).solve(click_snapshot())


def test_icon_solver_keeps_order_and_passes_challenge() -> None:
    api = FakeApi(points=[(0.1, 0.1), (0.9, 0.9), (0.5, 0.5)], image_relative=True)
    plan = IconClickSolver(SolverConfig(), api).solve(click_snapshot(prompt="Click on the shapes in order"))
    assert api.received_challenge == "Click on the shapes in order"
    assert [round(x) for x, _ in plan.clicks] == [52, 308, 180]


def test_icon_solver_maps_frame_proportions() -> None:
    snapshot = click_snapshot()
    frame_height, frame_width = snapshot.frame.shape[:2]
    plan = IconClickSolver(SolverConfig(), FakeApi(points=[(0.5, 0.25)])).solve(snapshot)
    assert plan.clicks == [(frame_width * 0.5, frame_height * 0.25)]


# ---------------------------------------------------------------- human mouse
def test_min_jerk_profile_is_monotonic() -> None:
    samples = [min_jerk(step / 50) for step in range(51)]
    assert samples[0] == 0 and samples[-1] == pytest.approx(1)
    assert all(later >= earlier for earlier, later in zip(samples, samples[1:]))


def test_move_path_lands_exactly_on_target() -> None:
    rng = random.Random(1)
    path = generate_move_path((10, 10), (410, 260), rng)
    assert (path[-1].x, path[-1].y) == (410, 260)
    assert 12 <= len(path) <= 90
    assert all(step.delay_s > 0 for step in path)
    assert 0.1 < sum(step.delay_s for step in path) < 3.0


def test_move_path_is_curved_not_straight() -> None:
    path = generate_move_path((0, 0), (400, 0), random.Random(2))
    assert max(abs(step.y) for step in path) > 2.0


def test_drag_path_overshoots_then_corrects() -> None:
    rng = random.Random(3)
    start, end = (100.0, 500.0), (307.0, 500.0)
    path = generate_drag_path(start, end, rng, overshoot_range_px=(3.0, 6.0))
    assert max(step.x for step in path) > end[0] + 2
    assert (path[-1].x, path[-1].y) == end
    assert max(abs(step.y - start[1]) for step in path) < 8.0


class RecordingBackend:
    def __init__(self) -> None:
        self.events: list[tuple[str, float, float]] = []
        self._position: Point = (0.0, 0.0)

    def position(self) -> Point:
        return self._position

    def move_to(self, x: float, y: float) -> None:
        self._position = (x, y)
        self.events.append(("move", x, y))

    def press(self) -> None:
        self.events.append(("press", *self._position))

    def release(self) -> None:
        self.events.append(("release", *self._position))


def test_human_mouse_drag_presses_on_handle_and_releases_on_target() -> None:
    backend = RecordingBackend()
    mouse = HumanMouse(backend, MouseConfig(), rng=random.Random(4), sleep=lambda _seconds: None)
    mouse.drag((50.0, 50.0), (250.0, 50.0))
    kinds = [event[0] for event in backend.events]
    assert kinds.count("press") == 1 and kinds[-1] == "release"
    press = backend.events[kinds.index("press")]
    assert (press[1], press[2]) == (50.0, 50.0)
    assert (backend.events[-1][1], backend.events[-1][2]) == (250.0, 50.0)


# ---------------------------------------------------------------- TikTok server link
def test_parse_server_status_maps_known_and_unknown_states() -> None:
    status = parse_server_status({"status": "CONNECTED", "username": "shop", "error": "", "connectedClients": 3})
    assert status == ServerStatus(ConnectionState.CONNECTED, "shop", "", 3)
    assert parse_server_status({"status": "WEIRD"}).state == ConnectionState.ERROR


def test_parse_live_check_and_clean_username() -> None:
    result = parse_live_check({"isLive": True, "status": "LIVE", "message": "ok", "roomId": "7", "viewerCount": 12})
    assert result.is_live and result.room_id == "7" and result.viewer_count == 12
    assert clean_username("  @@shop.vn ") == "shop.vn"


# ---------------------------------------------------------------- config
def test_config_round_trip_and_unknown_keys() -> None:
    original = AppConfig()
    original.general.max_retries = 5
    original.desktop.roi = [1, 2, 3, 4]
    data = original.to_dict()
    data["general"]["not_a_real_key"] = True
    restored = AppConfig.from_dict(data)
    assert restored == original
