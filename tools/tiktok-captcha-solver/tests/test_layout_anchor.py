"""Content-anchored LIVE Studio layout: margin/padding round the capture must not move the slider, canvas or disc."""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from core.detector import analyze_layout, find_slider_controls, max_travel_px, tight_crop_canvas
from core.pipeline import anchor_live_layout
from core.types import Box, CaptchaLayout, CaptchaSnapshot
from solvers.rotate_solver import compute_rotate_drag_distance, find_rotate_disc

MODAL_SIZE = (362, 553)  # w, h
MODAL_BG = (38, 38, 38)
CANVAS = Box(25, 227, 312, 193)
CANVAS_BG = (30, 23, 21)  # LIVE Studio's faintly blue dark grey
DISC_CENTER, DISC_RADIUS, SEAM_RADIUS = (182, 324), 85, 49
TRACK = Box(25, 448, 313, 38)
THUMB = Box(27, 448, 54, 38)
CONFIRM = Box(25, 450, 312, 40)
PADDINGS = [  # left, top, right, bottom, colour
    (70, 45, 12, 110, (0, 0, 0)),
    (6, 90, 85, 20, (235, 235, 235)),
    (40, 10, 70, 25, MODAL_BG),
    (5, 35, 90, 10, (120, 60, 30)),
]
POSITION_TOLERANCE_PX = 1.5


def fill(image: np.ndarray, box: Box, colour: tuple[int, int, int]) -> None:
    image[box.y : box.bottom, box.x : box.right] = colour


def live_modal(with_slider: bool = True) -> np.ndarray:
    modal = np.full((MODAL_SIZE[1], MODAL_SIZE[0], 3), MODAL_BG, np.uint8)
    cv2.putText(modal, "LIVE will end in:", (110, 40), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
    cv2.putText(modal, "Drag the slider to rotate", (25, 200), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
    fill(modal, CANVAS, CANVAS_BG)
    cx, cy = DISC_CENTER
    cv2.circle(modal, DISC_CENTER, DISC_RADIUS, (235, 190, 60), -1)  # sky
    disc_mask = np.zeros(modal.shape[:2], np.uint8)
    cv2.circle(disc_mask, DISC_CENTER, DISC_RADIUS, 255, -1)
    lower = np.zeros_like(disc_mask)
    lower[cy:] = 255
    modal[(disc_mask > 0) & (lower > 0)] = (60, 140, 40)  # grass
    cv2.circle(modal, DISC_CENTER, SEAM_RADIUS, (200, 200, 210), -1)  # rotated inner disc
    cv2.rectangle(modal, (cx - 30, cy - 10), (cx + 10, cy + 25), (40, 40, 220), -1)
    cv2.circle(modal, DISC_CENTER, SEAM_RADIUS, (255, 255, 255), 2)  # seam halo
    if with_slider:
        fill(modal, TRACK, (51, 51, 51))
        fill(modal, THUMB, (107, 107, 107))
        tip = (THUMB.x + THUMB.w // 2 + 5, THUMB.y + THUMB.h // 2)
        cv2.line(modal, (tip[0] - 7, tip[1] - 7), tip, (255, 255, 255), 2)
        cv2.line(modal, (tip[0] - 7, tip[1] + 7), tip, (255, 255, 255), 2)
        cv2.putText(modal, "Slide to complete", (135, 472), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (150, 150, 150), 1)
    else:
        fill(modal, CONFIRM, (85, 45, 254))
    return modal


def pad(image: np.ndarray, left: int, top: int, right: int, bottom: int, colour: tuple[int, int, int]) -> np.ndarray:
    return cv2.copyMakeBorder(image, top, bottom, left, right, cv2.BORDER_CONSTANT, value=colour)


def snapshot_of(frame: np.ndarray) -> CaptchaSnapshot:
    height, width = frame.shape[:2]
    return CaptchaSnapshot(
        frame=frame, origin=(0.0, 0.0), layout=analyze_layout(frame), window_origin=(0.0, 0.0), modal_box=Box(0, 0, width, height)
    )


def test_slider_found_from_its_look() -> None:
    controls = find_slider_controls(live_modal())
    assert controls is not None
    assert controls.handle == THUMB
    assert controls.track.right == TRACK.right
    assert controls.max_travel_px == max_travel_px(TRACK, THUMB)


def test_canvas_is_shrink_wrapped_above_the_slider() -> None:
    modal = live_modal()
    controls = find_slider_controls(modal)
    assert controls is not None
    assert tight_crop_canvas(modal, controls.track, controls.background) == CANVAS


def test_disc_centre_found_in_the_picture_not_assumed_at_its_centre() -> None:
    crop = CANVAS.crop(live_modal())
    disc = find_rotate_disc(crop)
    assert disc is not None and disc.inner is not None
    assert abs(disc.outer.cx + CANVAS.x - DISC_CENTER[0]) <= POSITION_TOLERANCE_PX
    assert abs(disc.outer.cy + CANVAS.y - DISC_CENTER[1]) <= POSITION_TOLERANCE_PX
    assert abs(disc.outer.radius - DISC_RADIUS) <= 2
    assert abs(disc.inner.radius - SEAM_RADIUS) <= 3


@pytest.mark.parametrize("padding", PADDINGS)
def test_padding_does_not_move_anything(padding: tuple[int, int, int, int, tuple[int, int, int]]) -> None:
    left, top = padding[0], padding[1]
    plain = anchor_live_layout(snapshot_of(live_modal())).snapshot.layout
    padded_anchor = anchor_live_layout(snapshot_of(pad(live_modal(), *padding)))
    padded = padded_anchor.snapshot.layout
    assert padded_anchor.slider_source == "opencv" and padded_anchor.is_canvas_tight
    for name in ("slider_track", "slider_handle", "image"):
        before, after = getattr(plain, name), getattr(padded, name)
        assert before is not None and after == before.shifted(left, top), name
    assert padded.image is not None
    disc = find_rotate_disc(padded.image.crop(padded_anchor.snapshot.frame))
    assert disc is not None
    assert abs(disc.outer.cx + padded.image.x - left - DISC_CENTER[0]) <= POSITION_TOLERANCE_PX
    assert abs(disc.outer.cy + padded.image.y - top - DISC_CENTER[1]) <= POSITION_TOLERANCE_PX


def test_rotate_distance_uses_measured_travel() -> None:
    controls = find_slider_controls(pad(live_modal(), *PADDINGS[0]))
    assert controls is not None
    expected = (TRACK.right - THUMB.right) / 4
    assert compute_rotate_drag_distance(90, controls.max_travel_px) == pytest.approx(expected)


def test_confirm_modal_gets_no_slider() -> None:
    frame = live_modal(with_slider=False)
    height, width = frame.shape[:2]
    layout = CaptchaLayout(image=CANVAS, confirm_button=CONFIRM)
    snapshot = CaptchaSnapshot(frame=frame, origin=(0.0, 0.0), layout=layout, modal_box=Box(0, 0, width, height))
    anchored = anchor_live_layout(snapshot).snapshot.layout
    assert not anchored.has_slider
    assert anchored.image == CANVAS


def test_web_snapshot_is_left_alone() -> None:
    frame = live_modal()
    snapshot = CaptchaSnapshot(frame=frame, origin=(0.0, 0.0), layout=CaptchaLayout(image=Box(0, 0, 10, 10)))
    assert anchor_live_layout(snapshot).snapshot is snapshot
