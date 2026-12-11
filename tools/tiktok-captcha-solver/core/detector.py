"""Find a TikTok captcha dialog in a screenshot and map its parts.

Pure OpenCV heuristics, no templates:
1. find_panel_candidates: bright (white) panels of dialog size on a darker app.
2. analyze_layout: inside a panel, the textured image, the slider track/handle
   below it, or the confirm button, plus the inner circle of a rotate captcha.
A panel counts as a captcha only if it has an image AND (a slider OR a button).
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from core.types import Box, CaptchaLayout, Circle

PANEL_BRIGHTNESS_MIN = 232
PANEL_CLOSE_KERNEL_PX = 5
MIN_DIALOG_WIDTH_PX = 220
DIALOG_SCREEN_FRACTION_RANGE = (0.005, 0.85)
DIALOG_ASPECT_RANGE = (0.42, 1.9)
PANEL_FILL_RANGE = (0.12, 0.92)

BORDER_SAMPLE_PX = 4
STRONG_DIFF_THRESHOLD = 30
WEAK_DIFF_THRESHOLD = 10
# LIVE Studio's dark dialog (#262626) can hold a dark navy picture (the "select the icons in order" canvas sits
# only ~17 levels off the dialog): when nothing clears the strong threshold the picture is looked for again here.
DARK_IMAGE_DIFF_THRESHOLD = WEAK_DIFF_THRESHOLD
IMAGE_OPEN_KERNEL_PX = 5
MIN_BOX_AREA_FRACTION = 0.0015
MIN_IMAGE_AREA_FRACTION = 0.10
MIN_IMAGE_TEXTURE_STD = 10.0  # only rejects flat panels; real captcha photos sit far above
MIN_HEADER_HEIGHT_PX = 12

TRACK_MIN_WIDTH_FRACTION = 0.55  # of image width
TRACK_HEIGHT_RANGE = (0.06, 0.42)  # of image height
TRACK_MIN_ASPECT = 4.0
HANDLE_ASPECT = 1.4  # handle width / track height
HANDLE_MAX_TRACK_FRACTION = 0.25
# A captcha's slider sits right under its picture and spans it. Without this, any wide input box beside a
# picture (e.g. a remote-desktop chat box over the LIVE Studio window) passed for a slider.
TRACK_MIN_IMAGE_OVERLAP = 0.6  # shared horizontal span / the narrower of picture and track
TRACK_MAX_GAP_FRACTION = 0.5  # gap between picture bottom and track top / picture height
# A captcha dialog keeps a white margin round its slider. A bar flush with the panel's left, right or bottom edge
# is the panel's own frame (e.g. the toolbar at the bottom of a game preview in LIVE Studio), not a slider.
TRACK_MIN_EDGE_MARGIN_PX = 2
# A slider shows its handle at the left end; a coloured bar of one colour end to end is a Confirm button (the
# full-width red "Confirm" under the picture in LIVE Studio's dialog passed for a slider and got dragged).
HANDLE_MIN_CONTRAST = 25  # max channel gap between the handle's and the rest of the bar's median colour
# A slider track is a solid bar; a row of small text ("Audio 2026..." under the Confirm button) only fills part.
TRACK_MIN_FILL = 0.8

BUTTON_MIN_ASPECT = 1.8
BUTTON_WIDTH_RANGE = (0.12, 0.95)  # of dialog width: LIVE Studio's Confirm spans the picture
BUTTON_MIN_HEIGHT_PX = 18
BUTTON_MIN_SATURATION = 70
BUTTON_MIN_UNIFORM_FRACTION = 0.55
BUTTON_UNIFORM_TOLERANCE = 25
BUTTON_TOP_SLACK_PX = 4
BUTTON_IMAGE_SPAN_SLACK = 0.05  # of picture width: the Confirm button sits under the picture, inside its span

ROTATE_IMAGE_ASPECT_RANGE = (0.8, 1.25)
CIRCLE_RADIUS_RANGE = (0.18, 0.45)  # of the image's shorter side
CIRCLE_CENTER_TOLERANCE = 0.15  # of the image's shorter side
HOUGH_DP = 1.2
HOUGH_CANNY_HIGH = 100
HOUGH_ACCUMULATOR = 28
HOUGH_BLUR_KERNEL_PX = 5
# A rotate captcha's inner disc shows a seam (and often a halo) all the way round; a Hough hit on an
# ordinary photo (e.g. a slide puzzle) only follows a short arc. Measured: real disc ~1.0, false hit ~0.1.
CIRCLE_MIN_EDGE_COVERAGE = 0.4
CIRCLE_EDGE_CANNY_THRESHOLDS = (50, 150)
CIRCLE_EDGE_BAND_PX = 2
CIRCLE_EDGE_SAMPLES = 360

# Content-anchored controls (LIVE Studio modal): the slider and the picture are found from what they look like,
# never from where a 362x553 modal puts them, so margin/padding round the capture cannot shift them.
CONTROL_SCAN_Y_RANGE = (0.25, 0.98)  # of dialog height
THUMB_MIN_BG_DIFF = 25  # grey levels off the dialog background (seen: thumb 107 on 38)
THUMB_MAX_SATURATION = 90  # grey or slate thumbs (seen: 0 and 71); keeps the red Confirm button (~200) out
THUMB_ASPECT_RANGE = (0.8, 2.1)
THUMB_MIN_SIDE_PX = 16
THUMB_OPEN_KERNEL_PX = 5  # cuts the bar's 1-2 px border line off the thumb
# A thumb whose bar is also off the background (light bar on a white dialog) is split from it along strong edges,
# then regrown to its exact outline from its own grey level.
THUMB_SPLIT_CANNY_THRESHOLDS = (50, 150)
THUMB_REGROW_PX = 3
THUMB_LEVEL_TOLERANCE = 20
THUMB_MAX_WIDTH_FRACTION = 0.35  # of dialog width
THUMB_MIN_FILL = 0.6  # a solid block; the ">" glyph only punches a small hole
THUMB_MAX_STD = 45.0  # over the thumb's own pixels (a round thumb's box holds background corners)
THUMB_GLYPH_INSET = 0.25  # the ">" is looked for in the thumb's centre half
THUMB_GLYPH_MIN_LIFT = 40  # grey levels off the thumb's median: a white ">" on grey or a dark one on white
THUMB_GLYPH_MIN_PIXELS = 4
TRACK_MIN_BG_DIFF = 8  # the bar is only a little off the background (seen: 51 on 38)
# The bar is followed by its own grey level, so margin next to a bar that reaches the capture's edge is not taken in.
TRACK_LEVEL_TOLERANCE = 10
TRACK_LEVEL_MIN_TOLERANCE = 3
TRACK_LEVEL_SAMPLE_THUMBS = 2  # bar level: median of this many thumb widths right of the thumb
# Off-level pixels bridged on the way (a divider, the letters of "Slide to complete"): up to one thumb height.
# The bar's end only moves on bar-level pixels, and a few background pixels in a row end it, so margin past the bar
# is never counted, even when it happens to share the bar's grey.
TRACK_BACKGROUND_MATCH = 3  # grey levels: a pixel this close to the dialog background is background
TRACK_MAX_BACKGROUND_RUN_PX = 3
TRACK_MIN_TRAVEL_THUMBS = 2.0  # bar right of the thumb, in thumb widths
BACKGROUND_MAX_CANDIDATES = 3  # margin round the capture can outnumber the dialog's own background
BACKGROUND_MIN_SHARE = 0.08  # of all pixels
BACKGROUND_MIN_SEPARATION = 12  # grey levels between two candidates
TRACK_SURROUND_GAP_PX = 2  # the background is read in strips this far above and below the track
TRACK_SURROUND_PX = 4
CANVAS_MIN_DIFF = 10
CANVAS_MIN_SATURATION_LIFT = 20
CANVAS_CLOSE_KERNEL_PX = 5
CANVAS_MIN_WIDTH_FRACTION = 0.5  # of the control's width

ANNOTATION_COLORS = {
    "image": (0, 200, 0),
    "header": (200, 200, 0),
    "slider_track": (255, 128, 0),
    "slider_handle": (0, 128, 255),
    "confirm_button": (255, 0, 255),
    "circle": (0, 255, 255),
}
ANNOTATION_THICKNESS = 2


def _in_range(value: float, bounds: tuple[float, float]) -> bool:
    return bounds[0] <= value <= bounds[1]


def _boxes_from_mask(mask: np.ndarray, min_area: float) -> list[Box]:
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boxes = [Box(*cv2.boundingRect(contour)) for contour in contours]
    return [box for box in boxes if box.area >= min_area]


def find_panel_candidates(screen_bgr: np.ndarray) -> list[Box]:
    """Bright dialog-sized panels, largest first."""
    gray = cv2.cvtColor(screen_bgr, cv2.COLOR_BGR2GRAY)
    mask = np.where(gray >= PANEL_BRIGHTNESS_MIN, 255, 0).astype(np.uint8)
    kernel = np.ones((PANEL_CLOSE_KERNEL_PX, PANEL_CLOSE_KERNEL_PX), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    screen_area = gray.shape[0] * gray.shape[1]

    candidates: list[Box] = []
    for box in _boxes_from_mask(mask, screen_area * DIALOG_SCREEN_FRACTION_RANGE[0]):
        if box.w < MIN_DIALOG_WIDTH_PX:
            continue
        if not _in_range(box.area / screen_area, DIALOG_SCREEN_FRACTION_RANGE):
            continue
        if not _in_range(box.aspect, DIALOG_ASPECT_RANGE):
            continue
        fill = cv2.countNonZero(box.crop(mask)) / box.area
        if _in_range(fill, PANEL_FILL_RANGE):
            candidates.append(box)
    return sorted(candidates, key=lambda candidate: candidate.area, reverse=True)


def estimate_background_color(dialog_bgr: np.ndarray) -> np.ndarray:
    border = BORDER_SAMPLE_PX
    samples = np.concatenate(
        [
            dialog_bgr[:border].reshape(-1, 3),
            dialog_bgr[-border:].reshape(-1, 3),
            dialog_bgr[:, :border].reshape(-1, 3),
            dialog_bgr[:, -border:].reshape(-1, 3),
        ]
    )
    return np.median(samples, axis=0)


def color_distance(image_bgr: np.ndarray, color: np.ndarray) -> np.ndarray:
    return np.abs(image_bgr.astype(np.int16) - color.astype(np.int16)).max(axis=2).astype(np.uint8)


def _pick_image_box(distance: np.ndarray, dialog_gray: np.ndarray) -> Box | None:
    for threshold in (STRONG_DIFF_THRESHOLD, DARK_IMAGE_DIFF_THRESHOLD):
        image = _largest_textured_box(distance, dialog_gray, threshold)
        if image is not None:
            return image
    return None


def _largest_textured_box(distance: np.ndarray, dialog_gray: np.ndarray, threshold: int) -> Box | None:
    mask = np.where(distance >= threshold, 255, 0).astype(np.uint8)
    kernel = np.ones((IMAGE_OPEN_KERNEL_PX, IMAGE_OPEN_KERNEL_PX), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    dialog_area = dialog_gray.shape[0] * dialog_gray.shape[1]
    textured = [
        box
        for box in _boxes_from_mask(mask, dialog_area * MIN_IMAGE_AREA_FRACTION)
        if float(box.crop(dialog_gray).std()) >= MIN_IMAGE_TEXTURE_STD
    ]
    if not textured:
        return None
    return max(textured, key=lambda box: box.area)


def _pick_slider_track(dialog_bgr: np.ndarray, distance: np.ndarray, image: Box) -> Box | None:
    controls_top = image.bottom
    region = distance[controls_top:]
    if region.size == 0:
        return None
    weak = np.where(region >= WEAK_DIFF_THRESHOLD, 255, 0).astype(np.uint8)
    min_area = distance.size * MIN_BOX_AREA_FRACTION
    for box in sorted(_boxes_from_mask(weak, min_area), key=lambda item: item.y):
        if box.w < image.w * TRACK_MIN_WIDTH_FRACTION or box.aspect < TRACK_MIN_ASPECT:
            continue
        if not _in_range(box.h / image.h, TRACK_HEIGHT_RANGE) or not _is_under_image(box, image):
            continue
        if _touches_panel_edge(box, region.shape):
            continue
        if cv2.countNonZero(box.crop(weak)) / box.area < TRACK_MIN_FILL:
            continue
        track = box.shifted(0, controls_top)
        if _is_handleless_colour_bar(dialog_bgr, track):
            continue
        return track
    return None


def _touches_panel_edge(track_in_controls: Box, controls_shape: tuple[int, ...]) -> bool:
    controls_height, controls_width = controls_shape[:2]
    margin = TRACK_MIN_EDGE_MARGIN_PX
    return (
        track_in_controls.x < margin
        or track_in_controls.right > controls_width - margin
        or track_in_controls.bottom > controls_height - margin
    )


def _is_under_image(track_in_controls: Box, image: Box) -> bool:
    """track_in_controls: y measured from the picture's bottom edge."""
    overlap = min(track_in_controls.right, image.right) - max(track_in_controls.x, image.x)
    is_aligned = overlap >= TRACK_MIN_IMAGE_OVERLAP * min(track_in_controls.w, image.w)
    return is_aligned and track_in_controls.y <= image.h * TRACK_MAX_GAP_FRACTION


def _is_handleless_colour_bar(dialog_bgr: np.ndarray, track: Box) -> bool:
    """A saturated bar whose left end looks like the rest: a Confirm button, not a slider with its handle."""
    crop = track.crop(dialog_bgr)
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    if float(hsv[:, :, 1].mean()) < BUTTON_MIN_SATURATION:
        return False  # grey/white sliders keep the old behaviour
    handle_width = handle_from_track(track).w
    handle_color = np.median(crop[:, :handle_width].reshape(-1, 3), axis=0)
    rest_color = np.median(crop[:, handle_width:].reshape(-1, 3), axis=0)
    return float(np.abs(handle_color - rest_color).max()) < HANDLE_MIN_CONTRAST


def handle_from_track(track: Box) -> Box:
    handle_width = int(min(track.h * HANDLE_ASPECT, track.w * HANDLE_MAX_TRACK_FRACTION))
    return Box(track.x, track.y, handle_width, track.h)


def _is_button_like(crop_bgr: np.ndarray) -> bool:
    hsv = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2HSV)
    if float(hsv[:, :, 1].mean()) >= BUTTON_MIN_SATURATION:
        return True
    gray = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2GRAY)
    uniform = np.abs(gray.astype(np.int16) - int(np.median(gray))) <= BUTTON_UNIFORM_TOLERANCE
    return float(uniform.mean()) >= BUTTON_MIN_UNIFORM_FRACTION


def _pick_confirm_button(dialog_bgr: np.ndarray, distance: np.ndarray, image: Box) -> Box | None:
    dialog_height, dialog_width = distance.shape
    strong = np.where(distance >= STRONG_DIFF_THRESHOLD, 255, 0).astype(np.uint8)
    min_area = distance.size * MIN_BOX_AREA_FRACTION
    buttons = []
    for box in _boxes_from_mask(strong, min_area):
        if box.y < image.bottom - BUTTON_TOP_SLACK_PX or box.h < BUTTON_MIN_HEIGHT_PX:
            continue
        if box.aspect < BUTTON_MIN_ASPECT or not _in_range(box.w / dialog_width, BUTTON_WIDTH_RANGE):
            continue
        slack = image.w * BUTTON_IMAGE_SPAN_SLACK
        if box.x < image.x - slack or box.right > image.right + slack:
            continue
        if _is_button_like(box.crop(dialog_bgr)):
            buttons.append(box)
    if not buttons:
        return None
    return max(buttons, key=lambda box: (box.right, box.area))


def circle_edge_coverage(gray: np.ndarray, cx: float, cy: float, radius: float) -> float:
    """Share of the circle (0..1) that runs along an edge, within a couple of pixels."""
    edges = cv2.Canny(gray, *CIRCLE_EDGE_CANNY_THRESHOLDS)
    band = 2 * CIRCLE_EDGE_BAND_PX + 1
    edges = cv2.dilate(edges, np.ones((band, band), np.uint8))
    angles = np.linspace(0, 2 * np.pi, CIRCLE_EDGE_SAMPLES, endpoint=False)
    xs = np.clip((cx + radius * np.cos(angles)).astype(int), 0, gray.shape[1] - 1)
    ys = np.clip((cy + radius * np.sin(angles)).astype(int), 0, gray.shape[0] - 1)
    return float((edges[ys, xs] > 0).mean())


def detect_inner_circle(dialog_bgr: np.ndarray, image: Box) -> Circle | None:
    crop = image.crop(dialog_bgr)
    gray = cv2.medianBlur(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY), HOUGH_BLUR_KERNEL_PX)
    short_side = min(image.w, image.h)
    circles = cv2.HoughCircles(
        gray,
        cv2.HOUGH_GRADIENT,
        dp=HOUGH_DP,
        minDist=short_side,
        param1=HOUGH_CANNY_HIGH,
        param2=HOUGH_ACCUMULATOR,
        minRadius=int(short_side * CIRCLE_RADIUS_RANGE[0]),
        maxRadius=int(short_side * CIRCLE_RADIUS_RANGE[1]),
    )
    if circles is None:
        return None
    center_x, center_y = image.w / 2, image.h / 2
    tolerance = short_side * CIRCLE_CENTER_TOLERANCE
    for cx, cy, radius in circles[0]:
        if abs(cx - center_x) > tolerance or abs(cy - center_y) > tolerance:
            continue
        if circle_edge_coverage(gray, cx, cy, radius) < CIRCLE_MIN_EDGE_COVERAGE:
            continue  # an arc in the photo, not the rotate disc
        return Circle(float(cx + image.x), float(cy + image.y), float(radius))
    return None


def analyze_layout(dialog_bgr: np.ndarray) -> CaptchaLayout:
    background = estimate_background_color(dialog_bgr)
    distance = color_distance(dialog_bgr, background)
    dialog_gray = cv2.cvtColor(dialog_bgr, cv2.COLOR_BGR2GRAY)
    image = _pick_image_box(distance, dialog_gray)
    if image is None:
        return CaptchaLayout()

    dialog_width = dialog_bgr.shape[1]
    header = Box(0, 0, dialog_width, image.y) if image.y >= MIN_HEADER_HEIGHT_PX else None
    track = _pick_slider_track(dialog_bgr, distance, image)
    if track is not None:
        circle = None
        if _in_range(image.aspect, ROTATE_IMAGE_ASPECT_RANGE):
            circle = detect_inner_circle(dialog_bgr, image)
        return CaptchaLayout(
            image=image, header=header, slider_track=track, slider_handle=handle_from_track(track), inner_circle=circle
        )
    confirm = _pick_confirm_button(dialog_bgr, distance, image)
    return CaptchaLayout(image=image, header=header, confirm_button=confirm)


def dominant_level(channel: np.ndarray) -> int:
    """Most common 8-bit value."""
    return int(np.bincount(channel.ravel(), minlength=256).argmax())


def background_candidates(gray: np.ndarray) -> list[int]:
    """The most common grey levels, well apart: the dialog background is one of them even under heavy margin."""
    counts = np.bincount(gray.ravel(), minlength=256)
    picked: list[int] = []
    for level in np.argsort(counts)[::-1]:
        if counts[level] < gray.size * BACKGROUND_MIN_SHARE or len(picked) >= BACKGROUND_MAX_CANDIDATES:
            break
        if all(abs(int(level) - other) >= BACKGROUND_MIN_SEPARATION for other in picked):
            picked.append(int(level))
    return picked or [dominant_level(gray)]


@dataclass(frozen=True)
class SliderControls:
    track: Box
    handle: Box
    background: int  # dialog background grey level the controls were found against

    @property
    def max_travel_px(self) -> float:
        return max_travel_px(self.track, self.handle)


def max_travel_px(track: Box, handle: Box) -> float:
    """How far the handle can move: from its right edge to the bar's right edge."""
    return float(track.right - handle.right)


@dataclass(frozen=True)
class _BarLevels:
    bar: int
    tolerance: int
    background: int


def _walk_bar(row: np.ndarray, levels: _BarLevels, start: int, step: int, max_gap: int) -> int:
    """Last column from start (moving by step) at the bar's level; runs of up to max_gap other pixels are bridged,
    runs of more than TRACK_MAX_BACKGROUND_RUN_PX background pixels are not."""
    edge, gap, background_run, x = start - step, 0, 0, start
    while 0 <= x < row.size:
        value = int(row[x])
        if abs(value - levels.bar) <= levels.tolerance:
            edge, gap, background_run = x, 0, 0
        else:
            gap += 1
            is_background = abs(value - levels.background) <= TRACK_BACKGROUND_MATCH
            background_run = background_run + 1 if is_background else 0
            if gap > max_gap or background_run > TRACK_MAX_BACKGROUND_RUN_PX:
                break
        x += step
    return edge


def _is_thumb(gray: np.ndarray, thumb: Box, own_pixels: np.ndarray, dialog_width: int) -> bool:
    """own_pixels: the component's mask over thumb's box (True on the thumb itself)."""
    if min(thumb.w, thumb.h) < THUMB_MIN_SIDE_PX or thumb.w > dialog_width * THUMB_MAX_WIDTH_FRACTION:
        return False
    if not _in_range(thumb.aspect, THUMB_ASPECT_RANGE) or np.count_nonzero(own_pixels) < THUMB_MIN_FILL * thumb.area:
        return False
    crop = thumb.crop(gray).astype(np.int16)
    body = crop[own_pixels]
    if float(body.std()) >= THUMB_MAX_STD:
        return False
    inset_x, inset_y = int(thumb.w * THUMB_GLYPH_INSET), int(thumb.h * THUMB_GLYPH_INSET)
    core = crop[inset_y : thumb.h - inset_y, inset_x : thumb.w - inset_x]
    glyph = np.count_nonzero(np.abs(core - int(np.median(body))) >= THUMB_GLYPH_MIN_LIFT)
    return glyph >= THUMB_GLYPH_MIN_PIXELS


def _regrow_thumb(gray: np.ndarray, seed: Box, level: int) -> tuple[Box, np.ndarray] | None:
    """seed (edge-trimmed) grown back to every pixel of its own grey level nearby: (thumb, own pixels mask)."""
    grown = Box(seed.x - THUMB_REGROW_PX, seed.y - THUMB_REGROW_PX, seed.w + 2 * THUMB_REGROW_PX, seed.h + 2 * THUMB_REGROW_PX)
    area = grown.clamped(gray.shape[1], gray.shape[0])
    if area is None:
        return None
    same_level = np.abs(area.crop(gray).astype(np.int16) - level) <= THUMB_LEVEL_TOLERANCE
    rows, cols = np.nonzero(same_level)
    if rows.size == 0:
        return None
    top, left = int(rows.min()), int(cols.min())
    thumb = Box(area.x + left, area.y + top, int(cols.max()) - left + 1, int(rows.max()) - top + 1)
    return thumb, same_level[top : top + thumb.h, left : left + thumb.w]


def find_slider_controls(dialog_bgr: np.ndarray) -> SliderControls | None:
    """A uniform grey thumb with a ">" and the bar it sits on, traced along the thumb's rows.

    Searched in 25..98% of the dialog height at any x, against each background candidate; the longest bar wins.
    """
    gray = cv2.cvtColor(dialog_bgr, cv2.COLOR_BGR2GRAY)
    saturation = cv2.cvtColor(dialog_bgr, cv2.COLOR_BGR2HSV)[:, :, 1]
    found: list[SliderControls] = []
    for level in background_candidates(gray):
        controls = _find_slider_against(gray, saturation, level)
        if controls is None:
            continue
        # The background assumed must be the one round the track: a wrong guess (e.g. the picture's own dark
        # background) lets the bar walk bridge the real background and run on into margin.
        surrounding = _surrounding_level(gray, controls.track, controls.background)
        if abs(surrounding - controls.background) <= BACKGROUND_MIN_SEPARATION // 2:
            found.append(SliderControls(controls.track, controls.handle, surrounding))
    return max(found, key=lambda item: item.max_travel_px, default=None)


def _surrounding_level(gray: np.ndarray, track: Box, fallback: int) -> int:
    """The dialog background right round the track (margin can make another level commoner overall)."""
    above = gray[max(0, track.y - TRACK_SURROUND_GAP_PX - TRACK_SURROUND_PX) : max(0, track.y - TRACK_SURROUND_GAP_PX)]
    below = gray[track.bottom + TRACK_SURROUND_GAP_PX : track.bottom + TRACK_SURROUND_GAP_PX + TRACK_SURROUND_PX]
    strips = [strip[:, track.x : track.right].ravel() for strip in (above, below) if strip.size]
    pixels = np.concatenate(strips) if strips else np.empty(0, np.uint8)
    return dominant_level(pixels) if pixels.size else fallback


def _find_slider_against(gray: np.ndarray, saturation: np.ndarray, background: int) -> SliderControls | None:
    height, width = gray.shape
    top, bottom = int(height * CONTROL_SCAN_Y_RANGE[0]), int(height * CONTROL_SCAN_Y_RANGE[1])
    band = gray[top:bottom]
    is_off_background = np.abs(band.astype(np.int16) - background) >= THUMB_MIN_BG_DIFF
    mask = np.where(is_off_background & (saturation[top:bottom] <= THUMB_MAX_SATURATION), 255, 0).astype(np.uint8)
    edges = cv2.dilate(cv2.Canny(band, *THUMB_SPLIT_CANNY_THRESHOLDS), np.ones((3, 3), np.uint8))
    mask[edges > 0] = 0
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((THUMB_OPEN_KERNEL_PX, THUMB_OPEN_KERNEL_PX), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    best: SliderControls | None = None
    for label in range(1, count):
        x, y, w, h, _ = (int(value) for value in stats[label])
        level = int(np.median(band[y : y + h, x : x + w][labels[y : y + h, x : x + w] == label]))
        regrown = _regrow_thumb(gray, Box(x, y + top, w, h), level)
        if regrown is None or not _is_thumb(gray, regrown[0], regrown[1], width):
            continue
        thumb = regrown[0]
        row = gray[thumb.y + thumb.h // 2].astype(np.int16)
        sample = row[thumb.right : thumb.right + TRACK_LEVEL_SAMPLE_THUMBS * thumb.w]
        if sample.size == 0:
            continue
        bar_level = int(np.median(sample))
        if abs(bar_level - background) < TRACK_MIN_BG_DIFF:
            continue
        tolerance = max(TRACK_LEVEL_MIN_TOLERANCE, min(TRACK_LEVEL_TOLERANCE, abs(bar_level - background) // 2))
        levels = _BarLevels(bar_level, tolerance, background)
        left = min(thumb.x, _walk_bar(row, levels, thumb.x - 1, -1, thumb.h))
        right = max(thumb.right, _walk_bar(row, levels, thumb.right, 1, thumb.h) + 1)
        controls = SliderControls(Box(left, thumb.y, right - left, thumb.h), thumb, background)
        if controls.max_travel_px < TRACK_MIN_TRAVEL_THUMBS * thumb.w:
            continue
        if best is None or controls.max_travel_px > best.max_travel_px:
            best = controls
    return best


def tight_crop_canvas(dialog_bgr: np.ndarray, control: Box, background: int | None = None) -> Box | None:
    """The picture above control (slider track or Confirm), shrink-wrapped to its pixels on all four sides.

    Only the control's columns are searched; the lowest block wide enough wins (header text sits higher).
    background: the dialog's grey level when known (SliderControls.background), else the region's commonest.
    """
    if control.y <= 0 or control.w <= 0:
        return None
    gray = cv2.cvtColor(dialog_bgr, cv2.COLOR_BGR2GRAY)
    saturation = cv2.cvtColor(dialog_bgr, cv2.COLOR_BGR2HSV)[:, :, 1]
    left, right = max(0, control.x), min(gray.shape[1], control.right)
    region = gray[: control.y, left:right]
    region_saturation = saturation[: control.y, left:right]
    if background is None:
        background = dominant_level(region)
    on_background = region_saturation[region == background]
    if on_background.size == 0:
        return None  # the control's background does not reach above it: no picture to crop
    background_saturation = int(np.median(on_background))
    region, region_saturation = region.astype(np.int16), region_saturation.astype(np.int16)
    content = (np.abs(region - background) > CANVAS_MIN_DIFF) | (
        region_saturation - background_saturation > CANVAS_MIN_SATURATION_LIFT
    )
    content_mask = np.where(content, 255, 0).astype(np.uint8)
    kernel = np.ones((CANVAS_CLOSE_KERNEL_PX, CANVAS_CLOSE_KERNEL_PX), np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(content_mask, cv2.MORPH_CLOSE, kernel))
    min_area = gray.size * MIN_IMAGE_AREA_FRACTION
    best_label, best_bottom = 0, -1
    for label in range(1, count):
        _, y, w, h, _ = stats[label]
        if w < control.w * CANVAS_MIN_WIDTH_FRACTION or w * h < min_area:
            continue
        if y + h > best_bottom:
            best_label, best_bottom = label, int(y + h)
    if best_label == 0:
        return None
    ys, xs = np.nonzero((labels == best_label) & content)
    return Box(left + int(xs.min()), int(ys.min()), int(xs.max() - xs.min()) + 1, int(ys.max() - ys.min()) + 1)


class CaptchaDetector:
    """Locates a complete captcha layout inside a screen capture."""

    def detect(self, screen_bgr: np.ndarray, use_whole_capture: bool = False) -> tuple[Box, CaptchaLayout] | None:
        height, width = screen_bgr.shape[:2]
        candidates = find_panel_candidates(screen_bgr)
        if use_whole_capture:
            candidates.append(Box(0, 0, width, height))
        for box in candidates:
            layout = analyze_layout(box.crop(screen_bgr))
            if layout.is_complete:
                return box, layout
        return None


def draw_layout(frame_bgr: np.ndarray, layout: CaptchaLayout) -> np.ndarray:
    annotated = frame_bgr.copy()
    for name in ("image", "header", "slider_track", "slider_handle", "confirm_button"):
        box: Box | None = getattr(layout, name)
        if box is None:
            continue
        cv2.rectangle(annotated, (box.x, box.y), (box.right, box.bottom), ANNOTATION_COLORS[name], ANNOTATION_THICKNESS)
    circle = layout.inner_circle
    if circle is not None:
        center = (int(circle.cx), int(circle.cy))
        cv2.circle(annotated, center, int(circle.radius), ANNOTATION_COLORS["circle"], ANNOTATION_THICKNESS)
    return annotated
