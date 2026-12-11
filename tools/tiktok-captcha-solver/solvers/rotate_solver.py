"""Type 2 - Rotate / Whirl. Angle -> slider distance.

Angle source order: a confident local ring-match (free, instant) -> provider pool
(SadCaptcha / 2Captcha / CapSolver / Vision LLM) -> a weaker local match.

Slider mapping (same as TikTok's whirl widget), with the travel measured on the slider itself:
    distance = max_travel_px * angle / 360,   max_travel_px = track.right - handle.right

The disc is found in the picture by its own pixels (never assumed at the crop's centre): its contour gives the
centre and outer radius, then the seam between the rotating inner disc and the ring is looked for from that centre.

Local fallback (experimental): sample a thin ring just inside the inner disc and
just outside it, then find the circular shift that makes them agree. That shift
is the clockwise rotation the inner disc needs.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import cv2
import numpy as np

from core.detector import (
    CIRCLE_EDGE_BAND_PX,
    CIRCLE_EDGE_CANNY_THRESHOLDS,
    CIRCLE_MIN_EDGE_COVERAGE,
    color_distance,
    max_travel_px,
)
from core.types import Box, CaptchaSnapshot, CaptchaType, Circle, DragPlan, PlanSource, SolvePlan
from solvers.base import (
    CaptchaSolver,
    SolverError,
    encode_png_b64,
    require_image_box,
    require_slider,
    to_bgr,
)

FULL_TURN_DEG = 360.0
RING_SAMPLES = 360
RING_OFFSET_PX = 5.0  # clear of a thin border/halo on the disc edge, even with a 1-2 px Hough error
RING_OFFSET_TIGHT_PX = 3.0  # more confident on fine textures, but fooled by a border ring
OFFSETS_AGREE_DEG = 6.0
RING_BAND_OFFSETS_PX = (-1.0, 0.0, 1.0)
REFINE_CENTER_OFFSETS_PX = (-1.0, 0.0, 1.0)  # wider searches let the samples reach the border and lock onto it
REFINE_RADIUS_OFFSETS_PX = (-1.0, 0.0, 1.0)
# TikTok never shows a disc that is already upright: an answer this close to 0° means the source saw nothing to
# rotate (often: the picture is a slide puzzle, not a rotate one). Dragging ~0 px would only waste the attempt.
MIN_ROTATE_ANGLE_DEG = 3.0
_SHIFT_INDEX = (np.arange(RING_SAMPLES)[None, :] - np.arange(RING_SAMPLES)[:, None]) % RING_SAMPLES  # [shift, i]

LOGGER = logging.getLogger(__name__)
# Disc segmentation: the canvas background is read just inside the crop's edge (clear of a 1-2 px frame).
DISC_BORDER_INSET_PX = 3
DISC_BORDER_BAND_PX = 4
DISC_MIN_BG_DIFF = 25
DISC_MIN_SATURATION_LIFT = 25  # LIVE Studio's canvas is a faintly blue dark grey (S ~28), so S is taken relative
DISC_CLOSE_KERNEL_PX = 7
DISC_MIN_CIRCULARITY = 0.7  # 4*pi*area / perimeter^2
DISC_MIN_ENCLOSING_FILL = 0.8  # area / enclosing circle's area: a square (a crop filled edge to edge) scores 0.64
DISC_MIN_RADIUS_FRACTION = 0.2  # of the crop's shorter side
DISC_EDGE_MARGIN_PX = 1.0  # the whole disc must be inside the crop
SEAM_RADIUS_RANGE = (0.35, 0.92)  # of R_outer: inside the disc's own rim
SEAM_RADIUS_STEP_PX = 0.5
SEAM_PLATEAU_FRACTION = 0.97  # the edge band is a few px wide: take the middle of the best radii
SEAM_BLUR_KERNEL_PX = 5


@dataclass(frozen=True)
class RotateDisc:
    outer: Circle  # the whole disc (R_outer), in the analysed image's coordinates
    inner: Circle | None  # the seam (R_inner) round the rotating inner disc, same centre


def _border_pixels(image: np.ndarray) -> np.ndarray:
    height, width = image.shape[:2]
    inset, band = DISC_BORDER_INSET_PX, DISC_BORDER_BAND_PX
    channels = image.shape[2] if image.ndim == 3 else 1
    strips = (
        image[inset : inset + band, inset : width - inset],
        image[height - inset - band : height - inset, inset : width - inset],
        image[inset : height - inset, inset : inset + band],
        image[inset : height - inset, width - inset - band : width - inset],
    )
    return np.concatenate([strip.reshape(-1, channels) for strip in strips])


def find_seam_circle(image_bgr: np.ndarray, outer: Circle) -> Circle | None:
    """The circle (centred on the disc) that runs along an edge most of the way round, inside the disc's rim."""
    gray = cv2.medianBlur(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY), SEAM_BLUR_KERNEL_PX)
    band = 2 * CIRCLE_EDGE_BAND_PX + 1
    edges = cv2.dilate(cv2.Canny(gray, *CIRCLE_EDGE_CANNY_THRESHOLDS), np.ones((band, band), np.uint8)) > 0
    radii = np.arange(outer.radius * SEAM_RADIUS_RANGE[0], outer.radius * SEAM_RADIUS_RANGE[1], SEAM_RADIUS_STEP_PX)
    if radii.size == 0:
        return None
    angles = np.linspace(0, 2 * np.pi, RING_SAMPLES, endpoint=False)
    xs = np.clip((outer.cx + radii[:, None] * np.cos(angles)).astype(int), 0, gray.shape[1] - 1)
    ys = np.clip((outer.cy + radii[:, None] * np.sin(angles)).astype(int), 0, gray.shape[0] - 1)
    coverage = edges[ys, xs].mean(axis=1)
    best = int(np.argmax(coverage))
    if coverage[best] < CIRCLE_MIN_EDGE_COVERAGE:
        return None
    floor = coverage[best] * SEAM_PLATEAU_FRACTION
    low, high = best, best
    while low > 0 and coverage[low - 1] >= floor:
        low -= 1
    while high < radii.size - 1 and coverage[high + 1] >= floor:
        high += 1
    return Circle(outer.cx, outer.cy, float((radii[low] + radii[high]) / 2))


def find_rotate_disc(image_bgr: np.ndarray) -> RotateDisc | None:
    """Segment the colourful disc from the canvas background; None unless it is round and wholly in the picture."""
    height, width = image_bgr.shape[:2]
    if min(height, width) <= 2 * (DISC_BORDER_INSET_PX + DISC_BORDER_BAND_PX):
        return None
    background = np.median(_border_pixels(image_bgr), axis=0)
    saturation = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)[:, :, 1]
    background_saturation = float(np.median(_border_pixels(saturation)))
    is_disc = (color_distance(image_bgr, background) > DISC_MIN_BG_DIFF) | (
        saturation.astype(np.float32) - background_saturation > DISC_MIN_SATURATION_LIFT
    )
    kernel = np.ones((DISC_CLOSE_KERNEL_PX, DISC_CLOSE_KERNEL_PX), np.uint8)
    mask = cv2.morphologyEx(np.where(is_disc, 255, 0).astype(np.uint8), cv2.MORPH_CLOSE, kernel)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None
    contour = max(contours, key=cv2.contourArea)
    area, perimeter = cv2.contourArea(contour), cv2.arcLength(contour, True)
    (cx, cy), radius = cv2.minEnclosingCircle(contour)
    if perimeter <= 0 or radius < min(height, width) * DISC_MIN_RADIUS_FRACTION:
        return None
    circularity = 4 * np.pi * area / perimeter**2
    fill = area / (np.pi * radius**2)
    margin = DISC_EDGE_MARGIN_PX
    is_inside = cx - radius >= -margin and cy - radius >= -margin and cx + radius <= width - 1 + margin and cy + radius <= height - 1 + margin
    if circularity < DISC_MIN_CIRCULARITY or fill < DISC_MIN_ENCLOSING_FILL or not is_inside:
        return None
    outer = Circle(float(cx), float(cy), float(radius))
    return RotateDisc(outer, find_seam_circle(image_bgr, outer))


def is_upright_angle(angle_deg: float) -> bool:
    turned = angle_deg % FULL_TURN_DEG
    return min(turned, FULL_TURN_DEG - turned) < MIN_ROTATE_ANGLE_DEG


def compute_rotate_drag_distance(angle_deg: float, travel_px: float) -> float:
    """travel_px: the slider's measured max travel (track.right - handle.right)."""
    return travel_px * (angle_deg % FULL_TURN_DEG) / FULL_TURN_DEG


def sample_ring(image_bgr: np.ndarray, center: tuple[float, float], radius: float) -> np.ndarray:
    """Mean colour along a ring, one row per degree; angle grows clockwise on screen."""
    angles = np.linspace(0, 2 * np.pi, RING_SAMPLES, endpoint=False, dtype=np.float32)
    rings = []
    for band_offset in RING_BAND_OFFSETS_PX:
        band_radius = radius + band_offset
        map_x = (center[0] + band_radius * np.cos(angles)).reshape(1, -1).astype(np.float32)
        map_y = (center[1] + band_radius * np.sin(angles)).reshape(1, -1).astype(np.float32)
        sampled = cv2.remap(image_bgr, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        rings.append(sampled.reshape(RING_SAMPLES, -1).astype(np.float32))
    return np.mean(rings, axis=0)


def match_ring(image_bgr: np.ndarray, circle: Circle, ring_offset_px: float) -> tuple[float, float]:
    """Compare a ring just inside the disc with one just outside: (clockwise degrees, confidence 0..1)."""
    center = (circle.cx, circle.cy)
    inner_ring = sample_ring(image_bgr, center, circle.radius - ring_offset_px)
    outer_ring = sample_ring(image_bgr, center, circle.radius + ring_offset_px)
    costs = np.abs(inner_ring[_SHIFT_INDEX] - outer_ring[None]).mean(axis=(1, 2))  # = np.roll(inner, shift) per row
    best_shift = int(np.argmin(costs))
    median_cost = float(np.median(costs))
    if median_cost <= 0:
        return float(best_shift), 0.0
    confidence = max(0.0, 1.0 - float(costs[best_shift]) / median_cost)
    return float(best_shift) * FULL_TURN_DEG / RING_SAMPLES, confidence


def circular_difference_deg(first: float, second: float) -> float:
    difference = abs(first - second) % FULL_TURN_DEG
    return min(difference, FULL_TURN_DEG - difference)


def combine_offsets(primary: tuple[float, float], secondary: tuple[float, float]) -> tuple[float, float]:
    """Trust the border-safe (wider) offset; the tight one only adds confidence when it agrees."""
    if circular_difference_deg(primary[0], secondary[0]) <= OFFSETS_AGREE_DEG:
        return primary[0], max(primary[1], secondary[1])
    return primary


def estimate_rotation_angle(image_bgr: np.ndarray, circle: Circle) -> tuple[float, float]:
    """Return (clockwise degrees for the inner disc, confidence 0..1)."""
    return combine_offsets(match_ring(image_bgr, circle, RING_OFFSET_PX), match_ring(image_bgr, circle, RING_OFFSET_TIGHT_PX))


def _best_match(image_bgr: np.ndarray, circles: list[Circle], ring_offset_px: float) -> tuple[float, float]:
    return max((match_ring(image_bgr, circle, ring_offset_px) for circle in circles), key=lambda match: match[1])


def estimate_rotation_angle_refined(image_bgr: np.ndarray, circle: Circle) -> tuple[float, float]:
    """Search 1 px around the detected circle (Hough is often that far off) and keep the most confident match."""
    circles = [
        Circle(circle.cx + dx, circle.cy + dy, circle.radius + dr)
        for dx in REFINE_CENTER_OFFSETS_PX
        for dy in REFINE_CENTER_OFFSETS_PX
        for dr in REFINE_RADIUS_OFFSETS_PX
    ]
    return combine_offsets(_best_match(image_bgr, circles, RING_OFFSET_PX), _best_match(image_bgr, circles, RING_OFFSET_TIGHT_PX))


@dataclass(frozen=True)
class LocalAngle:
    angle: float  # slider degrees
    confidence: float
    detail: str


def crop_inner_disc(frame: np.ndarray, circle: Circle) -> np.ndarray:
    radius = int(circle.radius)
    box = Box(int(circle.cx) - radius, int(circle.cy) - radius, 2 * radius, 2 * radius)
    clamped = box.clamped(frame.shape[1], frame.shape[0])
    if clamped is None:
        raise SolverError("Vòng tròn trong nằm ngoài khung hình")
    return clamped.crop(frame)


class RotateSolver(CaptchaSolver):
    captcha_type = CaptchaType.ROTATE

    def _angle_from_api(self, snapshot: CaptchaSnapshot, image_box: Box, circle: Circle | None) -> tuple[float, str]:
        api = self._require_api()
        dom = snapshot.dom_images
        if dom.main is not None and dom.piece is not None:
            angle = api.solve_rotate(encode_png_b64(to_bgr(dom.main)), encode_png_b64(dom.piece))
        else:
            if circle is None:
                raise SolverError("Không tìm thấy vòng tròn trong để cắt ảnh gửi API")
            outer = image_box.crop(snapshot.frame)
            angle = api.solve_rotate(encode_png_b64(outer), encode_png_b64(crop_inner_disc(snapshot.frame, circle)))
        if is_upright_angle(angle):
            raise SolverError(f"API {api.name} trả góc {angle:.1f}° (không có gì để xoay)")
        return angle, f"API {api.name}"

    def _local_estimate(self, snapshot: CaptchaSnapshot, circle: Circle | None) -> LocalAngle:
        if not self._config.rotate_local_enabled or circle is None:
            raise SolverError("Rotate local tắt hoặc không thấy vòng tròn")
        relative_angle, confidence = estimate_rotation_angle_refined(snapshot.frame, circle)
        if not self._config.rotate_inner_clockwise:
            relative_angle = FULL_TURN_DEG - relative_angle
        slider_angle = relative_angle / self._config.rotate_relative_factor
        return LocalAngle(slider_angle, confidence, f"local ring-match {relative_angle:.0f}° conf={confidence:.2f}")

    def _try_local(self, snapshot: CaptchaSnapshot, circle: Circle | None) -> tuple[LocalAngle | None, str]:
        try:
            local = self._local_estimate(snapshot, circle)
        except SolverError as local_error:
            return None, str(local_error)
        return local, f"Rotate local không chắc chắn (conf={local.confidence:.2f})"

    @staticmethod
    def _seam_circle(snapshot: CaptchaSnapshot, image_box: Box) -> Circle | None:
        """The seam from the disc found in the picture (frame coordinates), else the detector's Hough circle."""
        disc = find_rotate_disc(image_box.crop(snapshot.frame))
        if disc is None or disc.inner is None:
            LOGGER.info("[ROTATE_DISC] không tách được đĩa tròn, dùng vòng Hough của detector: %s", snapshot.layout.inner_circle)
            return snapshot.layout.inner_circle
        outer, inner = disc.outer, disc.inner
        LOGGER.info(
            "[ROTATE_DISC] centre=(%.1f, %.1f) R_outer=%.1f R_inner=%.1f (frame offset %d,%d)",
            outer.cx + image_box.x, outer.cy + image_box.y, outer.radius, inner.radius, image_box.x, image_box.y,
        )
        return Circle(inner.cx + image_box.x, inner.cy + image_box.y, inner.radius)

    def _choose_angle(
        self, snapshot: CaptchaSnapshot, image_box: Box, circle: Circle | None
    ) -> tuple[float, PlanSource, str]:
        """Confident local match first (free), then the provider pool, then a weaker local match."""
        local, local_problem = self._try_local(snapshot, circle)
        if local is not None and is_upright_angle(local.angle):
            local, local_problem = None, f"Rotate local ra góc {local.angle:.1f}° (không có gì để xoay)"
        if local is not None and local.confidence >= self._config.rotate_local_trust_confidence:
            return local.angle, PlanSource.LOCAL, local.detail
        try:
            angle, detail = self._angle_from_api(snapshot, image_box, circle)
        except SolverError as api_problem:  # includes ApiError: every provider/key failed
            if local is not None and local.confidence >= self._config.rotate_local_min_confidence:
                return local.angle, PlanSource.LOCAL, local.detail
            raise SolverError(f"{api_problem}; {local_problem}") from api_problem
        return angle, PlanSource.API, detail

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        image_box = require_image_box(snapshot)
        track, handle = require_slider(snapshot)
        angle, source, detail = self._choose_angle(snapshot, image_box, self._seam_circle(snapshot, image_box))
        travel = max_travel_px(track, handle)
        distance = compute_rotate_drag_distance(angle, travel)
        return SolvePlan(
            captcha_type=self.captcha_type,
            source=source,
            detail=f"{detail}, góc {angle:.1f}° × {travel:.0f}px/360° -> kéo {distance:.1f}px",
            drag=DragPlan(start=handle.center, distance=distance),
        )
