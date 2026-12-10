"""Plain data types passed between detector, classifier, solvers and drivers.

Coordinate convention: every Box/Point inside a CaptchaLayout or SolvePlan is
relative to CaptchaSnapshot.frame (the cropped captcha dialog). Drivers convert
to their own space (screen pixels or CSS page pixels) with to_capture_point().
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum

import numpy as np

Point = tuple[float, float]


class CaptchaType(str, Enum):
    SLIDE = "slide"
    ROTATE = "rotate"
    OBJECT_3D = "object3d"
    ICON_CLICK = "icon_click"
    UNKNOWN = "unknown"

    @property
    def label(self) -> str:
        return CAPTCHA_TYPE_LABELS[self]


CAPTCHA_TYPE_LABELS: dict[CaptchaType, str] = {
    CaptchaType.SLIDE: "Slide Puzzle",
    CaptchaType.ROTATE: "Rotate / Whirl",
    CaptchaType.OBJECT_3D: "3D Same-Object",
    CaptchaType.ICON_CLICK: "Icon / Character Click",
    CaptchaType.UNKNOWN: "Unknown",
}

SOLVABLE_CAPTCHA_TYPES: tuple[CaptchaType, ...] = (
    CaptchaType.SLIDE,
    CaptchaType.ROTATE,
    CaptchaType.OBJECT_3D,
    CaptchaType.ICON_CLICK,
)


@dataclass(frozen=True)
class Box:
    x: int
    y: int
    w: int
    h: int

    @property
    def right(self) -> int:
        return self.x + self.w

    @property
    def bottom(self) -> int:
        return self.y + self.h

    @property
    def area(self) -> int:
        return self.w * self.h

    @property
    def aspect(self) -> float:
        if self.h == 0:
            return 0.0
        return self.w / self.h

    @property
    def center(self) -> Point:
        return (self.x + self.w / 2, self.y + self.h / 2)

    def point_at(self, fraction_x: float, fraction_y: float) -> Point:
        return (self.x + fraction_x * self.w, self.y + fraction_y * self.h)

    def shifted(self, dx: int, dy: int) -> "Box":
        return Box(self.x + dx, self.y + dy, self.w, self.h)

    def clamped(self, width: int, height: int) -> "Box | None":
        left = max(0, self.x)
        top = max(0, self.y)
        right = min(width, self.right)
        bottom = min(height, self.bottom)
        if right <= left or bottom <= top:
            return None
        return Box(left, top, right - left, bottom - top)

    def crop(self, image: np.ndarray) -> np.ndarray:
        return image[self.y : self.bottom, self.x : self.right]

    @staticmethod
    def from_list(values: list[int] | None) -> "Box | None":
        if not values or len(values) != 4:
            return None
        x, y, w, h = (int(value) for value in values)
        return Box(x, y, w, h)

    def to_list(self) -> list[int]:
        return [self.x, self.y, self.w, self.h]


@dataclass(frozen=True)
class Circle:
    cx: float
    cy: float
    radius: float


@dataclass
class CaptchaLayout:
    """Interactive parts of a captcha dialog, relative to the dialog frame."""

    image: Box | None = None
    header: Box | None = None
    slider_track: Box | None = None
    slider_handle: Box | None = None
    confirm_button: Box | None = None
    inner_circle: Circle | None = None

    @property
    def has_slider(self) -> bool:
        return self.slider_track is not None and self.slider_handle is not None

    @property
    def is_complete(self) -> bool:
        if self.image is None:
            return False
        return self.has_slider or self.confirm_button is not None


@dataclass
class DomImages:
    """Original captcha images pulled from the web DOM (natural resolution)."""

    main: np.ndarray | None = None  # slide background / rotate outer / click image
    piece: np.ndarray | None = None  # slide piece / rotate inner (may carry alpha)


@dataclass
class CaptchaSnapshot:
    frame: np.ndarray  # BGR crop of the captcha dialog
    origin: Point  # top-left of frame in driver coordinates (win_x + modal_x, win_y + modal_y)
    layout: CaptchaLayout
    prompt_text: str = ""
    type_hint: CaptchaType | None = None
    dom_images: DomImages = field(default_factory=DomImages)
    window_origin: Point | None = None  # (win_x, win_y) of the captured target window
    modal_box: Box | None = None  # (modal_x, modal_y, modal_w, modal_h) relative to window_origin

    def to_capture_point(self, point: Point) -> Point:
        return (self.origin[0] + point[0], self.origin[1] + point[1])

    @property
    def frame_box(self) -> Box:
        height, width = self.frame.shape[:2]
        return Box(0, 0, width, height)


@dataclass(frozen=True)
class Classification:
    captcha_type: CaptchaType
    confidence: float
    reason: str


class PlanSource(str, Enum):
    LOCAL = "local"
    API = "api"


@dataclass(frozen=True)
class DragPlan:
    start: Point  # frame coordinates of the slider handle
    distance: float  # horizontal pixels to move to the right
    # Puzzle slides only: where the piece is (frame coordinates) and how far it must travel, so the drag can
    # measure the piece/handle ratio on the way and aim the rest of it (see core.slide_calibration).
    piece_box: Box | None = None
    piece_distance: float | None = None


@dataclass
class SolvePlan:
    captcha_type: CaptchaType
    source: PlanSource
    detail: str
    drag: DragPlan | None = None
    clicks: list[Point] = field(default_factory=list)
    confirm: Point | None = None
