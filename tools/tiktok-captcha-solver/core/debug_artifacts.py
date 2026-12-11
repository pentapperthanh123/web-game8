"""Annotated debug images, so detection heuristics can be tuned on real captchas."""

from __future__ import annotations

import time
from pathlib import Path

import cv2
import numpy as np

from core.constants import DEBUG_DIR
from core.detector import draw_layout
from core.types import CaptchaSnapshot, SolvePlan

PLAN_COLOR = (0, 0, 255)
CONFIRM_COLOR = (255, 0, 255)
MARKER_RADIUS_PX = 7
DRAG_START_COLOR = (0, 0, 255)  # red cross where the mouse presses the slider thumb
DRAG_START_MARKER_PX = 18
LINE_THICKNESS = 2
ARROW_TIP_LENGTH = 0.15
LABEL_FONT_SCALE = 0.5
LABEL_OFFSET_PX = 8
PNG_EXTENSION = ".png"
TIMESTAMP_FORMAT = "%Y%m%d-%H%M%S"
MILLIS_PER_SECOND = 1000


def _to_int_point(point: tuple[float, float]) -> tuple[int, int]:
    return (int(round(point[0])), int(round(point[1])))


def draw_plan(snapshot: CaptchaSnapshot, plan: SolvePlan | None) -> np.ndarray:
    annotated = draw_layout(snapshot.frame, snapshot.layout)
    if plan is None:
        return annotated
    if plan.drag is not None:
        start = _to_int_point(plan.drag.start)
        end = _to_int_point((plan.drag.start[0] + plan.drag.distance, plan.drag.start[1]))
        cv2.arrowedLine(annotated, start, end, PLAN_COLOR, LINE_THICKNESS, tipLength=ARROW_TIP_LENGTH)
        cv2.drawMarker(annotated, start, DRAG_START_COLOR, cv2.MARKER_CROSS, DRAG_START_MARKER_PX, LINE_THICKNESS)
    for order, click in enumerate(plan.clicks, start=1):
        center = _to_int_point(click)
        cv2.circle(annotated, center, MARKER_RADIUS_PX, PLAN_COLOR, LINE_THICKNESS)
        label_origin = (center[0] + LABEL_OFFSET_PX, center[1] - LABEL_OFFSET_PX)
        cv2.putText(annotated, str(order), label_origin, cv2.FONT_HERSHEY_SIMPLEX, LABEL_FONT_SCALE, PLAN_COLOR, LINE_THICKNESS)
    if plan.confirm is not None:
        cv2.drawMarker(annotated, _to_int_point(plan.confirm), CONFIRM_COLOR, cv2.MARKER_CROSS, MARKER_RADIUS_PX * 2, LINE_THICKNESS)
    return annotated


def write_png(path: Path, image: np.ndarray) -> None:
    """cv2.imwrite cannot handle non-ASCII Windows paths; encode then write bytes."""
    is_ok, buffer = cv2.imencode(PNG_EXTENSION, image)
    if is_ok:
        path.write_bytes(buffer.tobytes())


def read_image(path: Path) -> np.ndarray | None:
    return cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_COLOR)


def save_debug_snapshot(snapshot: CaptchaSnapshot, tag: str, plan: SolvePlan | None = None) -> Path:
    DEBUG_DIR.mkdir(parents=True, exist_ok=True)
    millis = int(time.time() * MILLIS_PER_SECOND) % MILLIS_PER_SECOND
    stem = f"{time.strftime(TIMESTAMP_FORMAT)}-{millis:03d}-{tag}"
    write_png(DEBUG_DIR / f"{stem}-raw{PNG_EXTENSION}", snapshot.frame)
    annotated_path = DEBUG_DIR / f"{stem}-annotated{PNG_EXTENSION}"
    write_png(annotated_path, draw_plan(snapshot, plan))
    return annotated_path
