"""Measure, mid-drag, how far the puzzle piece moves per pixel of slider handle.

TikTok does not move the piece 1:1 with the handle on every build (the test page moves it 0.957 px per px), so a
drag planned from the gap distance alone can land a few px short or long. The drag is split in two: the handle is
moved part of the way, the screen is grabbed while the button is still held, the piece is found again, and the rest
of the drag is aimed with the measured ratio.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from core.types import Box

PIECE_INNER_MARGIN = 0.2  # of piece side: the inside of the piece, without the background its box corners show
MIN_TEMPLATE_SIDE_PX = 8
MIN_TEMPLATE_STD = 3.0
SEARCH_Y_PAD_PX = 4
SEARCH_BACK_PX = 6  # the piece may not have moved at all (or the page lagged)
SEARCH_AHEAD_FACTOR = 2.5  # of the handle move: room for pieces that run faster than the handle
MIN_MATCH_SCORE = 0.6
MIN_HANDLE_MOVE_PX = 15.0  # below this a 1 px measuring error skews the ratio too much
RATIO_RANGE = (0.5, 2.0)  # piece px per handle px outside this is a bad match, not a real slider


@dataclass(frozen=True)
class PieceShift:
    shift_px: float
    score: float


def inner_piece_box(piece: Box) -> Box | None:
    margin_x, margin_y = int(piece.w * PIECE_INNER_MARGIN), int(piece.h * PIECE_INNER_MARGIN)
    inner = Box(piece.x + margin_x, piece.y + margin_y, piece.w - 2 * margin_x, piece.h - 2 * margin_y)
    if inner.w < MIN_TEMPLATE_SIDE_PX or inner.h < MIN_TEMPLATE_SIDE_PX:
        return None
    return inner


def find_piece_shift(before: np.ndarray, piece: Box, after: np.ndarray, max_shift_px: float) -> PieceShift | None:
    """How far right the piece at `piece` in `before` sits in `after` (same coordinates), or None."""
    inner = inner_piece_box(piece)
    if inner is None:
        return None
    template = cv2.cvtColor(inner.crop(before), cv2.COLOR_BGR2GRAY)
    if template.shape != (inner.h, inner.w) or float(template.std()) < MIN_TEMPLATE_STD:
        return None
    gray = cv2.cvtColor(after, cv2.COLOR_BGR2GRAY)
    height, width = gray.shape
    left = max(0, inner.x - SEARCH_BACK_PX)
    right = min(width, int(inner.right + max_shift_px) + 1)
    top = max(0, inner.y - SEARCH_Y_PAD_PX)
    bottom = min(height, inner.bottom + SEARCH_Y_PAD_PX)
    strip = gray[top:bottom, left:right]
    if strip.shape[0] < inner.h or strip.shape[1] < inner.w:
        return None
    result = cv2.matchTemplate(strip, template, cv2.TM_CCOEFF_NORMED)
    _, score, _, location = cv2.minMaxLoc(result)
    if score < MIN_MATCH_SCORE:
        return None
    return PieceShift(float(left + location[0] - inner.x), float(score))


def piece_per_handle_ratio(shift: PieceShift | None, handle_move_px: float) -> float | None:
    """Piece px moved per handle px, or None when the measurement cannot be trusted."""
    if shift is None or handle_move_px < MIN_HANDLE_MOVE_PX:
        return None
    ratio = shift.shift_px / handle_move_px
    if not RATIO_RANGE[0] <= ratio <= RATIO_RANGE[1]:
        return None
    return ratio


def max_search_shift(handle_move_px: float) -> float:
    return handle_move_px * SEARCH_AHEAD_FACTOR
