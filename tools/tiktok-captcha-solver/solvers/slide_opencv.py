"""Type 1 - Slide Puzzle. Local OpenCV first (free), API fallback.

Two local strategies:
- DOM images (web): the piece PNG has an alpha mask; its outline is matched
  against the background's Canny edges (the gap has the same outline).
- Screenshot only (desktop): the piece sits at the left of the image and the gap
  is a darkened/lightened copy of the same pixels. Normalized cross-correlation
  on a high-pass image ignores that brightness change, so the piece's inner
  texture finds its gap.
"""

from __future__ import annotations

from dataclasses import dataclass
import logging

import cv2
import numpy as np

from core.constants import DEBUG_DIR
from core.detector import max_travel_px
from core.types import Box, CaptchaSnapshot, CaptchaType, DragPlan, PlanSource, SolvePlan
from solvers.base import (
    BGRA_CHANNELS,
    CaptchaSolver,
    SolverError,
    encode_png_b64,
    require_image_box,
    require_slider,
    to_bgr,
)

PIECE_SIZE_RATIOS = (0.26, 0.31, 0.36)  # piece side / image height
MIN_PIECE_SIDE_PX = 16
PIECE_INNER_MARGIN = 0.2  # crop away the piece outline / knobs
PIECE_X_CANDIDATES_PX = (0, 4, 8)
Y_SEARCH_STEP_PX = 2
Y_TOLERANCE_PX = 4
MIN_GAP_DISTANCE_RATIO = 0.8  # of piece side, keeps the search off the piece itself
MIN_TEMPLATE_STD = 4.0
HIGH_PASS_BLUR_SIGMA = 4.0

ALPHA_VISIBLE_MIN = 32
PIECE_EDGE_PAD_PX = 3
PIECE_CANNY_THRESHOLDS = (100, 200)
BACKGROUND_CANNY_THRESHOLDS = (50, 150)
BACKGROUND_BLUR_KERNEL = (3, 3)
EDGE_SCORE_GOOD = 0.35  # raw edge-correlation score treated as full confidence

LOGGER = logging.getLogger(__name__)
LEFT_SCAN_MAX_FRACTION = 0.25
PIECE_BRIGHT_EDGE_MIN = 195
PIECE_BRIGHT_SOLID_MIN = 225
PIECE_MIN_SIDE_PX = 18
RIGHT_GAP_MIN_PX = 5
Y_BAND_PAD_PX = 4
EDGE_WEIGHT = 0.85
DARKNESS_WEIGHT = 0.15
STRIP_CANNY_THRESHOLDS = (25, 80)
SLIDER_DEBUG_FILENAME = "slider_debug.png"
BLUE_BGR = (255, 120, 0)
RED_BGR = (0, 0, 255)


@dataclass(frozen=True)
class SlideMatch:
    distance_px: float  # in the analysed image's own pixels
    confidence: float  # 0..1
    method: str
    piece_box: Box | None = None


def high_pass(gray: np.ndarray) -> np.ndarray:
    gray_float = gray.astype(np.float32)
    return gray_float - cv2.GaussianBlur(gray_float, (0, 0), HIGH_PASS_BLUR_SIGMA)


def _best_gap_for_piece(texture: np.ndarray, piece_x: int, piece_y: int, side: int) -> tuple[float, float] | None:
    """Return (score, distance) for one piece hypothesis, or None if it is untestable."""
    height, width = texture.shape
    margin = int(side * PIECE_INNER_MARGIN)
    inner = side - 2 * margin
    template = texture[piece_y + margin : piece_y + margin + inner, piece_x + margin : piece_x + margin + inner]
    if template.shape != (inner, inner) or float(template.std()) < MIN_TEMPLATE_STD:
        return None
    search_left = piece_x + margin + int(side * MIN_GAP_DISTANCE_RATIO)
    top = max(0, piece_y + margin - Y_TOLERANCE_PX)
    bottom = min(height, piece_y + margin + inner + Y_TOLERANCE_PX)
    strip = texture[top:bottom, search_left:]
    if strip.shape[0] < inner or strip.shape[1] < inner:
        return None
    result = cv2.matchTemplate(strip, template, cv2.TM_CCOEFF_NORMED)
    _, score, _, location = cv2.minMaxLoc(result)
    gap_left = search_left + location[0]
    return float(score), float(gap_left - (piece_x + margin))


def _find_left_piece_box(gray: np.ndarray) -> Box | None:
    """Step 1: locate (piece_x, piece_y, piece_w, piece_h) inside the left 25% strip."""
    height, width = gray.shape
    left_limit = max(PIECE_MIN_SIDE_PX + 4, int(round(width * LEFT_SCAN_MAX_FRACTION)))
    left_strip = gray[:, :left_limit]
    edges = cv2.Canny(cv2.GaussianBlur(left_strip, (3, 3), 0), 60, 160)
    bright_edges = np.where((edges > 0) & (left_strip >= PIECE_BRIGHT_EDGE_MIN), 255, 0).astype(np.uint8)
    bright_solid = np.where(left_strip >= PIECE_BRIGHT_SOLID_MIN, 255, 0).astype(np.uint8)
    mask = cv2.bitwise_or(bright_edges, bright_solid)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))

    candidates = _contours_to_piece_boxes(mask, height, width)
    if not candidates:
        # Fallback for pieces without bright outlines: strongest closed Canny contour on left 25%.
        closed_edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        candidates = _contours_to_piece_boxes(closed_edges, height, width)
    if not candidates:
        return None
    return max(candidates, key=lambda b: b.area)


def _contours_to_piece_boxes(mask: np.ndarray, img_h: int, img_w: int) -> list[Box]:
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boxes: list[Box] = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        if w < PIECE_MIN_SIDE_PX or h < PIECE_MIN_SIDE_PX:
            continue
        if w > img_w * 0.4 or h > img_h * 0.7:
            continue
        boxes.append(Box(x, y, w, h))
    return boxes


def _extract_piece_outline(piece_gray: np.ndarray) -> np.ndarray:
    """Clean silhouette edge template of the left piece (isolates jigsaw contour, ignores clouds inside)."""
    edges = cv2.Canny(cv2.GaussianBlur(piece_gray, (3, 3), 0), 60, 160)
    bright_edges = np.where((edges > 0) & (piece_gray >= PIECE_BRIGHT_EDGE_MIN), 255, 0).astype(np.uint8)
    bright_solid = np.where(piece_gray >= PIECE_BRIGHT_SOLID_MIN, 255, 0).astype(np.uint8)
    mask = cv2.bitwise_or(bright_edges, bright_solid)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if contours:
        outline = np.zeros_like(piece_gray)
        largest = max(contours, key=cv2.contourArea)
        cv2.drawContours(outline, [largest], -1, 255, 2)
        return outline
    return edges


def _save_slider_debug(image_bgr: np.ndarray, piece: Box, hole_x: int) -> None:
    annotated = image_bgr.copy()
    cv2.rectangle(annotated, (piece.x, piece.y), (piece.right, piece.bottom), BLUE_BGR, 2)
    cv2.rectangle(annotated, (hole_x, piece.y), (hole_x + piece.w, piece.bottom), RED_BGR, 2)
    try:
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(DEBUG_DIR / SLIDER_DEBUG_FILENAME), annotated)
    except OSError:
        pass


def find_slide_distance_in_screenshot(image_bgr: np.ndarray) -> SlideMatch | None:
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    img_h, img_w = gray.shape
    piece = _find_left_piece_box(gray)
    if piece is not None:
        search_left = piece.right + RIGHT_GAP_MIN_PX
        search_right = img_w - piece.w
        y0 = max(0, piece.y - Y_BAND_PAD_PX)
        y1 = min(img_h, piece.bottom + Y_BAND_PAD_PX)
        strip = gray[y0:y1, search_left:img_w]
        if search_right >= search_left and strip.shape[0] >= piece.h and strip.shape[1] >= piece.w:
            piece_edges = _extract_piece_outline(piece.crop(gray))
            strip_edges = cv2.Canny(cv2.GaussianBlur(strip, (3, 3), 0), *STRIP_CANNY_THRESHOLDS)
            strip_edges = cv2.dilate(strip_edges, np.ones((3, 3), np.uint8))
            edge_map = cv2.matchTemplate(strip_edges, piece_edges, cv2.TM_CCOEFF_NORMED)

            # Interior darkness inside each (piece.h, piece.w) window: valid slice matches edge_map shape.
            rh, rw = edge_map.shape
            means = cv2.boxFilter(strip.astype(np.float32), -1, (piece.w, piece.h), normalize=True)
            top_off = piece.h // 2
            left_off = piece.w // 2
            win_means = means[top_off : top_off + rh, left_off : left_off + rw]
            span = float(win_means.max() - win_means.min())
            dark_map = (float(win_means.max()) - win_means) / span if span > 1.0 else np.zeros_like(edge_map)

            combined = EDGE_WEIGHT * np.clip(edge_map, 0.0, 1.0) + DARKNESS_WEIGHT * dark_map
            _, best_score, _, best_loc = cv2.minMaxLoc(combined)
            hole_x = search_left + best_loc[0]
            dx = float(hole_x - piece.x)
            _save_slider_debug(image_bgr, piece, hole_x)
            LOGGER.info("[SLIDER_SOLVE] piece=(%d,%d,%d,%d) -> hole_x=%d -> dx=%.1f", piece.x, piece.y, piece.w, piece.h, hole_x, dx)
            return SlideMatch(dx, min(1.0, max(0.0, float(best_score))), "y-locked-edge-dark", piece)

    # Legacy NCC fallback if no left piece contour was found.
    texture = high_pass(gray)
    best: SlideMatch | None = None
    for ratio in PIECE_SIZE_RATIOS:
        side = int(img_h * ratio)
        if side < MIN_PIECE_SIDE_PX:
            continue
        for piece_y in range(0, img_h - side + 1, Y_SEARCH_STEP_PX):
            for piece_x in PIECE_X_CANDIDATES_PX:
                outcome = _best_gap_for_piece(texture, piece_x, piece_y, side)
                if outcome is None:
                    continue
                score, distance = outcome
                if best is None or score > best.confidence:
                    best = SlideMatch(distance, max(0.0, score), "screenshot-ncc", Box(piece_x, piece_y, side, side))
    return best


def _piece_alpha(piece: np.ndarray) -> np.ndarray:
    if piece.ndim == 3 and piece.shape[2] == BGRA_CHANNELS:
        return piece[:, :, 3]
    gray = piece if piece.ndim == 2 else cv2.cvtColor(piece, cv2.COLOR_BGR2GRAY)
    return np.where(gray > 0, 255, 0).astype(np.uint8)


def match_piece_on_background(background: np.ndarray, piece: np.ndarray) -> SlideMatch | None:
    """Return the gap's left edge (background pixels), assuming the piece canvas starts at x=0."""
    alpha = _piece_alpha(piece)
    rows, cols = np.nonzero(alpha >= ALPHA_VISIBLE_MIN)
    if rows.size == 0:
        return None
    crop_left, crop_top = int(cols.min()), int(rows.min())
    alpha_crop = alpha[crop_top : rows.max() + 1, crop_left : cols.max() + 1]
    # Canny finds no gradient on the image border, so give the outline room first.
    padded = cv2.copyMakeBorder(alpha_crop, *(PIECE_EDGE_PAD_PX,) * 4, cv2.BORDER_CONSTANT, value=0)
    piece_edges = cv2.Canny(padded, *PIECE_CANNY_THRESHOLDS)
    template_left = crop_left - PIECE_EDGE_PAD_PX  # piece-canvas column of the template's first column

    background_gray = cv2.cvtColor(to_bgr(background), cv2.COLOR_BGR2GRAY)
    background_edges = cv2.Canny(cv2.GaussianBlur(background_gray, BACKGROUND_BLUR_KERNEL, 0), *BACKGROUND_CANNY_THRESHOLDS)
    if background_edges.shape[0] < piece_edges.shape[0] or background_edges.shape[1] < piece_edges.shape[1]:
        return None
    result = cv2.matchTemplate(background_edges, piece_edges, cv2.TM_CCOEFF_NORMED)
    _, score, _, location = cv2.minMaxLoc(result)
    confidence = min(1.0, max(0.0, score / EDGE_SCORE_GOOD))
    return SlideMatch(float(location[0] - template_left), confidence, "dom-edge")


class SlideSolver(CaptchaSolver):
    captcha_type = CaptchaType.SLIDE

    def _solve_locally(self, snapshot: CaptchaSnapshot, image_box: Box) -> tuple[SlideMatch, float, Box | None] | None:
        """Return the match, its scale (on-screen px per analysed px) and the piece in frame coordinates."""
        dom = snapshot.dom_images
        if dom.main is not None and dom.piece is not None:
            match = match_piece_on_background(dom.main, dom.piece)
            if match is not None:
                return match, image_box.w / dom.main.shape[1], None
        match = find_slide_distance_in_screenshot(image_box.crop(snapshot.frame))
        if match is None:
            return None
        piece = match.piece_box.shifted(image_box.x, image_box.y) if match.piece_box is not None else None
        return match, 1.0, piece

    def _solve_with_api(self, snapshot: CaptchaSnapshot, image_box: Box, local: SlideMatch | None) -> float:
        api = self._require_api()
        dom = snapshot.dom_images
        if dom.main is not None and dom.piece is not None:
            proportion = api.solve_slide(encode_png_b64(to_bgr(dom.main)), encode_png_b64(dom.piece))
            return proportion * image_box.w
        if local is None or local.piece_box is None:
            raise SolverError("Không tách được mảnh ghép để gửi API")
        puzzle = image_box.crop(snapshot.frame)
        piece = local.piece_box.crop(puzzle)
        proportion = api.solve_slide(encode_png_b64(puzzle), encode_png_b64(piece))
        return proportion * image_box.w - local.piece_box.x

    def _plan(
        self, snapshot: CaptchaSnapshot, distance: float, source: PlanSource, detail: str, piece: Box | None = None
    ) -> SolvePlan:
        track, handle = require_slider(snapshot)
        scaled = distance * self._config.slide_ratio
        travel = max_travel_px(track, handle)
        if 0 < travel < scaled:
            detail = f"{detail}, {scaled:.1f}px vượt hành trình -> giữ {travel:.0f}px"
            scaled = travel  # the handle stops at the bar's end anyway
        return SolvePlan(
            captcha_type=self.captcha_type,
            source=source,
            detail=f"{detail}, kéo {scaled:.1f}px",
            drag=DragPlan(start=handle.center, distance=scaled, piece_box=piece, piece_distance=distance),
        )

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        image_box = require_image_box(snapshot)
        require_slider(snapshot)
        local = self._solve_locally(snapshot, image_box)
        piece = local[2] if local is not None else None
        if local is not None and local[0].confidence >= self._config.slide_min_confidence:
            match, scale, _ = local
            detail = f"OpenCV {match.method} conf={match.confidence:.2f}"
            return self._plan(snapshot, match.distance_px * scale, PlanSource.LOCAL, detail, piece)

        local_match = local[0] if local is not None else None
        if self._usable_api is not None:
            distance = self._solve_with_api(snapshot, image_box, local_match)
            return self._plan(snapshot, distance, PlanSource.API, "API puzzle", piece)
        if local is None:
            raise SolverError("OpenCV không tìm được khe ghép và chưa cấu hình API")
        match, scale, _ = local
        detail = f"OpenCV {match.method} conf thấp={match.confidence:.2f} (không có API, vẫn thử)"
        return self._plan(snapshot, match.distance_px * scale, PlanSource.LOCAL, detail, piece)
