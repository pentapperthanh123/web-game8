"""Detect -> Classify -> Solve -> Act -> Verify -> Retry loop.

Runs on a worker thread and talks to the UI only through emit(PipelineEvent).
A captcha "episode" ends when the captcha disappears (solved), when a solver
cannot plan (abort), or after max_retries failed attempts (alert + cooldown).

Safety rails, because every wrong answer counts against the account at TikTok:
- a detected panel is only a captcha if its prompt was read (require_prompt_text);
- after max_failed_episodes failed episodes within failure_window_s auto-solving pauses (the app keeps
  running, watching and alarming) until enough failures age out of the window;
- alert_only (default) never moves the mouse: it watches for LIVE Studio's inactivity check (and confirmed
  captchas) and raises an alarm so the streamer answers it in person.
"""

from __future__ import annotations

import logging
import threading
import time
from collections import deque
from dataclasses import dataclass, field, replace
from enum import Enum
from pathlib import Path
from typing import Callable, Any

import cv2
import numpy as np

from core.alert_keywords import AlertCategory, KeywordAlertTracker, format_keyword_alert_message, match_alert_keyword
from core.cancellation import StopRequested, interruptible_sleep, raise_if_stopped
from core.classifier import CONFIDENCE_DOM_HINT, CaptchaClassifier, PromptFamily, match_prompt_family
from core.config import AppConfig
from core.constants import DEBUG_DIR, FORCE_TYPE_AUTO, RunMode
from core.debug_artifacts import draw_plan, read_image, save_debug_snapshot, write_png
from core.detector import CaptchaDetector, analyze_layout, find_slider_controls, max_travel_px, tight_crop_canvas
from core.human_mouse import HumanMouse
from core.ocr import OptionalOcr
from core.presence_check import beep, find_presence_check, send_webhook
from core.slide_calibration import find_piece_shift, max_search_shift, piece_per_handle_ratio
from core.telegram_alert import (
    annotate_alert_box,
    format_box_coords,
    format_screen_info,
    is_telegram_configured,
    send_telegram_alert,
)
from core.types import SOLVABLE_CAPTCHA_TYPES, Box, CaptchaLayout, CaptchaSnapshot, CaptchaType, Classification, SolvePlan
from drivers.base import CaptchaDriver
from solvers import create_solver_registry
from solvers.base import CaptchaSolver, SolverError
from solvers.rotate_solver import find_rotate_disc


LOGGER = logging.getLogger(__name__)
EVENT_SOLVE_ALERT_PREFIX = "🛡️ Phát hiện & đang giải Captcha"
LIVE_CROP_FILENAME = "live_crop.png"
# Proportional geometry of TikTok LIVE Studio's 362x553 modal when pixel-contour layout is incomplete.
MODAL_CANVAS_X_RANGE = (0.06, 0.94)
MODAL_CANVAS_Y_RANGE = (0.42, 0.78)
MODAL_CONTROL_Y_CENTER = 0.85
MODAL_CONTROL_HALF_H = 0.04
MODAL_SLIDER_HANDLE_WIDTH = 0.16  # left edge 0.06 + 0.08 = 0.14*w center
# Last resort when the thumb cannot be found from its look: where the 362x553 modal puts it when nothing pads it.
MODAL_REFERENCE_SIZE = (362, 553)
THUMB_NOMINAL_SIZE_PX = (42, 36)  # at MODAL_REFERENCE_SIZE, scaled with the modal
MODAL_THUMB_CENTER = (0.145, 0.855)
DETECTOR_HANDLE_Y_RANGE = (0.80, 0.90)  # a detector handle in this band is kept rather than the proportional guess
TIGHT_CROP_DEBUG_FILENAME = "tight_crop_debug.png"
DEBUG_CANVAS_COLOR = (0, 200, 0)  # green: tight-cropped picture
DEBUG_CONTROL_COLOR = (0, 255, 255)  # yellow: track, handle, Confirm
DEBUG_DISC_COLOR = (0, 0, 255)  # red: rotate disc (R_outer thick, seam R_inner thin)
DEBUG_LINE_PX = 2


def proportional_thumb(modal_w: int, modal_h: int) -> Box:
    w = int(round(THUMB_NOMINAL_SIZE_PX[0] * modal_w / MODAL_REFERENCE_SIZE[0]))
    h = int(round(THUMB_NOMINAL_SIZE_PX[1] * modal_h / MODAL_REFERENCE_SIZE[1]))
    cx, cy = MODAL_THUMB_CENTER[0] * modal_w, MODAL_THUMB_CENTER[1] * modal_h
    return Box(int(round(cx - w / 2)), int(round(cy - h / 2)), w, h)


def _fallback_slider(layout: CaptchaLayout, modal_w: int, modal_h: int) -> tuple[Box, Box] | None:
    """(track, handle) at the modal's proportions, or None to keep a detector handle already in the slider band."""
    handle = layout.slider_handle
    if handle is not None and DETECTOR_HANDLE_Y_RANGE[0] <= handle.center[1] / modal_h <= DETECTOR_HANDLE_Y_RANGE[1]:
        return None
    thumb = proportional_thumb(modal_w, modal_h)
    return Box(thumb.x, thumb.y, max(thumb.w + 1, modal_w - 2 * thumb.x), thumb.h), thumb


@dataclass(frozen=True)
class LayoutAnchor:
    snapshot: CaptchaSnapshot
    slider_source: str  # opencv | proportional | detector | "" (no slider)
    is_canvas_tight: bool


def anchor_live_layout(snapshot: CaptchaSnapshot) -> LayoutAnchor:
    """LIVE Studio modal (desktop): slider and picture re-found from their content, not from the modal's proportions.

    Margin or padding round the capture (or a modal of another size) cannot shift them: the thumb is found by its
    look anywhere in 25..98% of the height, the track traced along its rows, and the picture shrink-wrapped above the
    control. Web snapshots (no modal_box) are returned unchanged.
    """
    layout = snapshot.layout
    if snapshot.modal_box is None:
        return LayoutAnchor(snapshot, "", False)
    frame = snapshot.frame
    modal_h, modal_w = frame.shape[:2]
    slider_source = ""
    background: int | None = None
    # Margin can hide the slider from the detector too: look for it unless the detector saw a Confirm button.
    controls = find_slider_controls(frame) if layout.confirm_button is None else None
    if controls is not None:
        layout = replace(layout, slider_track=controls.track, slider_handle=controls.handle)
        slider_source, background = "opencv", controls.background
    elif layout.has_slider:
        fallback = _fallback_slider(layout, modal_w, modal_h)
        slider_source = "detector" if fallback is None else "proportional"
        if fallback is not None:
            layout = replace(layout, slider_track=fallback[0], slider_handle=fallback[1])
    control = layout.slider_track if layout.has_slider else layout.confirm_button
    canvas = tight_crop_canvas(frame, control, background) if control is not None else None
    if canvas is not None:
        layout = replace(layout, image=canvas)
    return LayoutAnchor(replace(snapshot, layout=layout), slider_source, canvas is not None)


def save_tight_crop_debug(snapshot: CaptchaSnapshot, captcha_type: CaptchaType) -> None:
    """debug/tight_crop_debug.png: picture (green), controls (yellow), rotate disc (red) as the solver will see them."""
    layout = snapshot.layout
    annotated = snapshot.frame.copy()
    if layout.image is not None:
        box = layout.image
        cv2.rectangle(annotated, (box.x, box.y), (box.right - 1, box.bottom - 1), DEBUG_CANVAS_COLOR, DEBUG_LINE_PX)
    for box in (layout.slider_track, layout.slider_handle, layout.confirm_button):
        if box is not None:
            cv2.rectangle(annotated, (box.x, box.y), (box.right - 1, box.bottom - 1), DEBUG_CONTROL_COLOR, DEBUG_LINE_PX)
    if captcha_type == CaptchaType.ROTATE and layout.image is not None:
        disc = find_rotate_disc(layout.image.crop(snapshot.frame))
        if disc is not None:
            center = (int(round(disc.outer.cx + layout.image.x)), int(round(disc.outer.cy + layout.image.y)))
            cv2.circle(annotated, center, int(round(disc.outer.radius)), DEBUG_DISC_COLOR, DEBUG_LINE_PX)
            cv2.drawMarker(annotated, center, DEBUG_DISC_COLOR, cv2.MARKER_CROSS, 12, DEBUG_LINE_PX)
            if disc.inner is not None:
                cv2.circle(annotated, center, int(round(disc.inner.radius)), DEBUG_DISC_COLOR, 1)
    try:
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        write_png(DEBUG_DIR / TIGHT_CROP_DEBUG_FILENAME, annotated)
    except OSError:
        pass


def format_drag_log(captcha_type: CaptchaType, snapshot: CaptchaSnapshot, plan: SolvePlan) -> str | None:
    """[ROTATE_DRAG] thumb_abs=(x, y) -> drag_dx=... -> end_abs=(x+dx, y), in physical screen pixels."""
    if plan.drag is None:
        return None
    x, y = snapshot.to_capture_point(plan.drag.start)
    dx = plan.drag.distance
    return (
        f"[{captcha_type.value.upper()}_DRAG] thumb_abs=({round(x)}, {round(y)}) -> drag_dx={dx:.1f} "
        f"-> end_abs=({round(x + dx)}, {round(y)})"
    )


def build_live_modal_layout(modal_w: int, modal_h: int, is_click_type: bool) -> CaptchaLayout:
    """Proportional 362x553 modal layout: canvas 6..94% x 42..78%, Confirm at (0.50, 0.85), handle at (0.14, 0.85)."""
    cx0 = int(round(modal_w * MODAL_CANVAS_X_RANGE[0]))
    cx1 = int(round(modal_w * MODAL_CANVAS_X_RANGE[1]))
    cy0 = int(round(modal_h * MODAL_CANVAS_Y_RANGE[0]))
    cy1 = int(round(modal_h * MODAL_CANVAS_Y_RANGE[1]))
    image = Box(cx0, cy0, max(1, cx1 - cx0), max(1, cy1 - cy0))
    header = Box(0, 0, modal_w, max(1, cy0))
    ctrl_y = int(round(modal_h * (MODAL_CONTROL_Y_CENTER - MODAL_CONTROL_HALF_H)))
    ctrl_h = max(20, int(round(modal_h * (2 * MODAL_CONTROL_HALF_H))))
    ctrl_box = Box(cx0, ctrl_y, image.w, ctrl_h)
    if is_click_type:
        return CaptchaLayout(image=image, header=header, confirm_button=ctrl_box)
    handle = Box(cx0, ctrl_y, max(20, int(round(modal_w * MODAL_SLIDER_HANDLE_WIDTH))), ctrl_h)
    return CaptchaLayout(image=image, header=header, slider_track=ctrl_box, slider_handle=handle)


def save_live_crop(snapshot: CaptchaSnapshot) -> None:
    """Save the cropped captcha canvas to debug/live_crop.png for verification."""
    image_box = snapshot.layout.image
    if image_box is None:
        return
    crop = image_box.crop(snapshot.frame)
    if crop.size == 0:
        return
    try:
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(DEBUG_DIR / LIVE_CROP_FILENAME), crop)
    except OSError:
        pass


class EventKind(str, Enum):
    INFO = "info"
    DETECTED = "detected"
    PLAN = "plan"
    SOLVED = "solved"
    RETRY = "retry"
    FAILED = "failed"
    ERROR = "error"
    STATS = "stats"
    PROVIDER = "provider"  # provider pool: key cooled down / switched provider


@dataclass
class TypeStats:
    attempts: int = 0
    solved: int = 0
    failed: int = 0


@dataclass
class PipelineEvent:
    kind: EventKind
    message: str
    captcha_type: CaptchaType | None = None
    preview: np.ndarray | None = None
    stats: dict[CaptchaType, TypeStats] | None = None
    highlight_box: tuple[int, int, int, int] | None = None
    clear_highlight: bool = False


class AttemptOutcome(str, Enum):
    EXECUTED = "executed"
    ABORTED = "aborted"
    DRY_RUN = "dry_run"


EventSink = Callable[[PipelineEvent], None]

# Slide and rotate share the prompt and the slider: when one was only guessed from the picture and its solver
# gives up, the other one gets a go before the attempt is abandoned.
SLIDER_FALLBACK_TYPE: dict[CaptchaType, CaptchaType] = {
    CaptchaType.ROTATE: CaptchaType.SLIDE,
    CaptchaType.SLIDE: CaptchaType.ROTATE,
}
# A drag shorter than this cannot solve a slider captcha (the answer was empty, e.g. a 0° rotation).
MIN_DRAG_DISTANCE_PX = 4.0
# A look-alike panel without a captcha prompt shows up on every scan: log it (and save its picture) this rarely.
UNCONFIRMED_REPORT_INTERVAL_S = 60.0
ALERT_MESSAGE = "🚨 TikTok LIVE đang yêu cầu xác minh — vào giải tay ngay (LIVE sẽ tắt khi hết giờ đếm ngược)"
ALERT_CLOSED_MESSAGE = "✅ Hộp xác minh TikTok LIVE đã đóng"
MIN_FAILED_EPISODES = 1
SOLVING_PAUSED_MESSAGE = (
    "⛔ Đã sai {count} lượt trong {window_min:.0f} phút — tạm ngừng tự giải để tránh TikTok khoá. "
    "Tool vẫn chạy, canh và cảnh báo: vào giải tay ngay!"
)
SOLVING_RESUMED_MESSAGE = "▶️ Lượt sai cũ đã quá hạn — tiếp tục tự giải captcha"
POST_SOLVE_RECHECK_S = 1.5


def parse_forced_type(value: str) -> CaptchaType | None:
    if value == FORCE_TYPE_AUTO:
        return None
    try:
        return CaptchaType(value)
    except ValueError:
        return None


def format_coord_trace(snapshot: CaptchaSnapshot, plan: SolvePlan) -> str:
    """Format full coordinate chain: [WIN] -> [MODAL] -> [SOLVER] -> [CLICK_ABS / DRAG_ABS]."""
    win_x, win_y = snapshot.window_origin if snapshot.window_origin is not None else snapshot.origin
    if snapshot.modal_box is not None:
        m = snapshot.modal_box
        modal_part = f"[MODAL: ({m.x},{m.y},{m.w},{m.h})]"
    else:
        fh, fw = snapshot.frame.shape[:2]
        modal_part = f"[MODAL: (0,0,{fw},{fh})]"

    abs_parts: list[str] = []
    if plan.drag is not None:
        sx, sy = snapshot.to_capture_point(plan.drag.start)
        ex = sx + plan.drag.distance
        abs_parts.append(f"DRAG_ABS: ({round(sx)},{round(sy)})->({round(ex)},{round(sy)})")
    if plan.clicks:
        pts = ", ".join(
            f"({round(p[0])},{round(p[1])})" for p in (snapshot.to_capture_point(c) for c in plan.clicks)
        )
        abs_parts.append(f"CLICK_ABS: [{pts}]")
    if plan.confirm is not None:
        cx, cy = snapshot.to_capture_point(plan.confirm)
        abs_parts.append(f"CONFIRM_ABS: ({round(cx)},{round(cy)})")
    actions_part = f"[{' | '.join(abs_parts)}]" if abs_parts else "[NO_ACTION]"
    return f"[WIN: ({round(win_x)},{round(win_y)})] -> {modal_part} -> [SOLVER: {plan.source.value} {plan.detail}] -> {actions_part}"


def execute_plan(
    plan: SolvePlan, snapshot: CaptchaSnapshot, mouse: HumanMouse, retarget: Callable[[float], float | None] | None = None
) -> None:
    mouse.think()
    if plan.drag is not None:
        start = snapshot.to_capture_point(plan.drag.start)
        mouse.drag(start, (start[0] + plan.drag.distance, start[1]), retarget)
    if plan.clicks:
        mouse.click_sequence([snapshot.to_capture_point(point) for point in plan.clicks])
    if plan.confirm is not None:
        mouse.click(snapshot.to_capture_point(plan.confirm))


def slide_retry_offset(attempt: int, step_px: float) -> float:
    """Extra drag for a slide retry: 0 on attempt 1, then -step, +step, -2*step, +2*step..."""
    retry = attempt - 1
    if retry <= 0 or step_px <= 0:
        return 0.0
    magnitude = step_px * ((retry + 1) // 2)
    return -magnitude if retry % 2 == 1 else magnitude


def nudge_slide_plan(plan: SolvePlan, attempt: int, step_px: float) -> SolvePlan:
    """The plan with its drag shifted by slide_retry_offset (unchanged for non-slide plans and attempt 1)."""
    offset = slide_retry_offset(attempt, step_px)
    if plan.captcha_type != CaptchaType.SLIDE or plan.drag is None or offset == 0:
        return plan
    piece_distance = plan.drag.piece_distance + offset if plan.drag.piece_distance is not None else None
    drag = replace(plan.drag, distance=plan.drag.distance + offset, piece_distance=piece_distance)
    return replace(plan, drag=drag, detail=f"{plan.detail} (thử lại: nhích {offset:+.0f}px → {drag.distance:.1f}px)")


def play_alert() -> None:
    try:
        import winsound
    except ImportError:
        return
    winsound.MessageBeep(winsound.MB_ICONEXCLAMATION)


class CaptchaPipeline:
    def __init__(
        self,
        config: AppConfig,
        driver: CaptchaDriver,
        emit: EventSink,
        classifier: CaptchaClassifier | None = None,
        solvers: dict[CaptchaType, CaptchaSolver] | None = None,
    ) -> None:
        self._config = config
        self._driver = driver
        self._emit = emit
        self._ocr = OptionalOcr()
        self._classifier = classifier or CaptchaClassifier(self._ocr)
        self._stop_event = threading.Event()  # replaced by run()'s event; read lazily by the provider pool
        self._solvers = (
            solvers
            if solvers is not None
            else create_solver_registry(config, notify=self._notify_provider, should_stop=self._is_stopping)
        )
        self._forced_type = parse_forced_type(config.general.force_type)
        self._stats = {captcha_type: TypeStats() for captcha_type in SOLVABLE_CAPTCHA_TYPES}
        self._failure_times: deque[float] = deque()
        self._is_solving_paused = False
        # The classifier's verdict on the last picture acted on (before any slider fallback), see _attempt
        self._last_classified_type = CaptchaType.UNKNOWN
        self._slide_ratio_measured: float | None = None  # piece px per handle px, last measured mid-drag
        self._last_unconfirmed_report = -UNCONFIRMED_REPORT_INTERVAL_S
        self._clock = time.monotonic

    @property
    def is_solving_paused(self) -> bool:
        return self._is_solving_paused

    def _info(
        self, message: str, kind: EventKind = EventKind.INFO, captcha_type: CaptchaType | None = None, preview: np.ndarray | None = None
    ) -> None:
        self._emit(PipelineEvent(kind, message, captcha_type, preview=preview))

    def _is_stopping(self) -> bool:
        return self._stop_event.is_set()

    def _notify_provider(self, message: str) -> None:
        self._emit(PipelineEvent(EventKind.PROVIDER, message))

    def _publish_stats(self) -> None:
        self._emit(PipelineEvent(EventKind.STATS, "", stats=dict(self._stats)))

    def run(self, stop_event: threading.Event, is_single_pass: bool = False) -> None:
        self._stop_event = stop_event
        self._driver.connect()
        self._info(f"Đã kết nối driver: {self._driver.name}")
        if self._config.general.alert_only:
            self._info("Chế độ chỉ báo động: tool chỉ canh và kêu khi TikTok yêu cầu xác minh, không di chuột")
        else:
            self._warn_if_prompt_unreadable()
        try:
            if self._config.general.alert_only:
                self._watch(stop_event, is_single_pass)
                return
            alert = self._config.alert
            keyword_tracker = KeywordAlertTracker(alert.keyword_cooldown_s)
            last_keyword_scan = -alert.keyword_scan_interval_s
            is_baseline_seeded = is_single_pass
            while not stop_event.is_set():
                if self._is_solving_paused:
                    # Hands off the mouse, but keep watching and alarming until the failure window clears
                    self._watch(stop_event, is_single_pass, should_return=self._try_resume_solving)
                    if is_single_pass:
                        return
                    continue
                has_captcha = self._handle_episode(stop_event)
                keyword_matched = False
                if not has_captcha and alert.keyword_ocr_enabled:
                    now = self._clock()
                    if now - last_keyword_scan >= alert.keyword_scan_interval_s:
                        last_keyword_scan = now
                        screen = self._driver.capture_screen()
                        if screen is not None:
                            keyword_matched, is_baseline_seeded = self._scan_keywords(
                                screen, alert, keyword_tracker, now, is_baseline_seeded, stop_event
                            )
                if is_single_pass:
                    if not has_captcha and not keyword_matched:
                        self._info("Không thấy captcha trên màn hình")
                    return
                wait_s = POST_SOLVE_RECHECK_S if (has_captcha or keyword_matched) else self._config.general.scan_interval_s
                stop_event.wait(wait_s)
        except StopRequested:
            return  # Stop pressed mid-episode: the UI already logged it
        finally:
            self._driver.close()

    def _watch(
        self, stop_event: threading.Event, is_single_pass: bool, should_return: Callable[[], bool] | None = None
    ) -> None:
        """Alarm loop: dark verification + OCR keyword alerts -> beep & Telegram, with per-category cooldown.

        should_return ends the loop early (checked once per scan): the solving loop uses it to resume.
        """
        alert = self._config.alert
        is_visible = False
        last_alarm = -alert.repeat_s
        last_keyword_scan = -alert.keyword_scan_interval_s
        keyword_tracker = KeywordAlertTracker(alert.keyword_cooldown_s)
        is_baseline_seeded = is_single_pass
        while not stop_event.is_set():
            if should_return is not None and should_return():
                return
            screen = self._driver.capture_screen()
            found = self._find_verification(screen)
            now = self._clock()
            is_first_appearance = False
            if found is not None and not is_visible:
                is_visible = True
                is_first_appearance = True
                self._info("Phát hiện hộp xác minh của TikTok", EventKind.DETECTED, preview=found.frame)
                self._save_debug(found, "verification")
            elif found is None and is_visible:
                is_visible = False
                last_alarm = -alert.repeat_s
                self._info("✅ Hộp xác minh đã đóng", EventKind.SOLVED)
                if alert.telegram_notify_closed:
                    send_telegram_alert(alert, ALERT_CLOSED_MESSAGE)
            if is_visible and now - last_alarm >= alert.repeat_s:
                last_alarm = now
                self._info(ALERT_MESSAGE, EventKind.FAILED)
                send_webhook(alert, ALERT_MESSAGE)
                tg_message = ALERT_MESSAGE
                snapshot: np.ndarray | None = None
                if found is not None:
                    fx, fy = int(round(found.origin[0])), int(round(found.origin[1]))
                    fh, fw = found.frame.shape[:2]
                    capture_size = (screen.shape[1], screen.shape[0]) if screen is not None else None
                    tg_message = f"{ALERT_MESSAGE}\n{format_box_coords(fx, fy, fw, fh, capture_size)}"
                    if is_first_appearance:
                        snapshot = annotate_alert_box(screen, fx, fy, fw, fh) if screen is not None else found.frame
                send_telegram_alert(alert, tg_message, snapshot)
                if self._config.general.sound_alert:
                    beep(alert.beep_count)

            keyword_matched = False
            if (
                alert.keyword_ocr_enabled
                and screen is not None
                and now - last_keyword_scan >= alert.keyword_scan_interval_s
            ):
                last_keyword_scan = now
                keyword_matched, is_baseline_seeded = self._scan_keywords(
                    screen, alert, keyword_tracker, now, is_baseline_seeded
                )

            if is_single_pass:
                if not is_visible and not keyword_matched:
                    self._info("Không thấy hộp xác minh trên màn hình")
                return
            stop_event.wait(self._config.general.scan_interval_s)

    def _scan_keywords(
        self,
        screen: np.ndarray,
        alert: Any,
        tracker: KeywordAlertTracker,
        now: float,
        is_baseline_seeded: bool,
        stop_event: threading.Event | None = None,
    ) -> tuple[bool, bool]:
        if not is_baseline_seeded:
            tracker.seed_baseline(self._ocr.read_text(screen))
            return False, True
        return self._check_keyword_alert(screen, alert, tracker, now, stop_event), True

    def _check_keyword_alert(
        self,
        screen: np.ndarray,
        alert: Any,
        tracker: KeywordAlertTracker,
        now: float,
        stop_event: threading.Event | None = None,
    ) -> bool:
        ocr_text = self._ocr.read_text(screen)
        match = match_alert_keyword(ocr_text)
        if not tracker.should_alert(match, now):
            return match is not None
        assert match is not None
        panel = find_presence_check(screen)
        if panel is None:
            detection = CaptchaDetector().detect(screen)
            panel = detection[0] if detection else None
        sh, sw = screen.shape[:2]
        capture_size = (sw, sh)
        if panel is not None:
            tg_image = annotate_alert_box(screen, panel.x, panel.y, panel.w, panel.h)
            location_line = format_box_coords(panel.x, panel.y, panel.w, panel.h, capture_size)
        else:
            tg_image = screen
            location_line = format_screen_info(capture_size) or f"📐 Khung quét: {sw}x{sh}"
        message = f"{format_keyword_alert_message(match)}\n{location_line}"
        self._info(message, EventKind.DETECTED, preview=tg_image)
        send_telegram_alert(alert, message, tg_image, include_timestamp=False)
        send_webhook(alert, message)
        if self._config.general.sound_alert:
            beep(alert.beep_count)
        if (
            stop_event is not None
            and not self._config.general.alert_only
            and panel is not None
            and match.category in (AlertCategory.IDLE_WARNING, AlertCategory.VERIFICATION_PROMPT)
        ):
            snapshot = self._snapshot_from_modal(screen, panel, ocr_text)
            self._solve_snapshot_episode(snapshot, stop_event)
        return True

    def _snapshot_from_modal(self, screen: np.ndarray, modal_box: Box, ocr_text: str = "") -> CaptchaSnapshot:
        """Build a CaptchaSnapshot from a detected modal box, falling back to 362x553 proportions."""
        modal_frame = modal_box.crop(screen).copy()
        layout = analyze_layout(modal_frame)
        if not layout.is_complete:
            family = match_prompt_family(ocr_text)
            is_click_type = family in (PromptFamily.OBJECT_3D, PromptFamily.ICON)
            layout = build_live_modal_layout(modal_box.w, modal_box.h, is_click_type=is_click_type)
        win_x, win_y = self._driver.last_capture_origin
        return CaptchaSnapshot(
            frame=modal_frame,
            origin=(win_x + modal_box.x, win_y + modal_box.y),
            layout=layout,
            prompt_text=ocr_text,
            window_origin=(win_x, win_y),
            modal_box=modal_box,
        )

    def _find_verification(self, screen: np.ndarray | None = None) -> CaptchaSnapshot | None:
        """LIVE Studio's dark inactivity dialog, else a captcha whose prompt was read."""
        frame = screen if screen is not None else self._driver.capture_screen()
        if frame is not None:
            panel = find_presence_check(frame)
            if panel is not None:
                return CaptchaSnapshot(frame=panel.crop(frame).copy(), origin=(float(panel.x), float(panel.y)), layout=CaptchaLayout())
        return self._find_captcha()

    def _warn_if_prompt_unreadable(self) -> None:
        if not self._config.general.require_prompt_text or self._config.general.mode == RunMode.WEB.value:
            return
        if not self._classifier.can_read_prompt:
            self._info(
                "Chưa có OCR để đọc đề bài captcha: chế độ desktop sẽ KHÔNG thao tác chuột với captcha nào "
                "(cài OCR, dùng chế độ web, hoặc tắt require_prompt_text)",
                EventKind.ERROR,
            )

    def _find_captcha(self) -> CaptchaSnapshot | None:
        """The driver's snapshot, but only when its prompt confirms it is a captcha (see require_prompt_text)."""
        snapshot = self._driver.find_captcha()
        if snapshot is None or not self._config.general.require_prompt_text:
            return snapshot
        if self._classifier.has_captcha_prompt(snapshot):
            return snapshot
        self._report_unconfirmed(snapshot)
        return None

    def _report_unconfirmed(self, snapshot: CaptchaSnapshot) -> None:
        now = self._clock()
        if now - self._last_unconfirmed_report < UNCONFIRMED_REPORT_INTERVAL_S:
            return
        self._last_unconfirmed_report = now
        self._info("Bỏ qua vùng trông giống captcha nhưng không đọc được đề bài — không di chuột")
        self._save_debug(snapshot, "unconfirmed")

    def _prune_failures(self, now: float) -> int:
        window_s = self._config.general.failure_window_s
        while self._failure_times and now - self._failure_times[0] > window_s:
            self._failure_times.popleft()
        return len(self._failure_times)

    def _failure_budget(self) -> int:
        return max(MIN_FAILED_EPISODES, self._config.general.max_failed_episodes)

    def _count_failure(self) -> None:
        """Remember a failed episode; pause auto-solving (never the app) once the window's budget is spent."""
        general = self._config.general
        now = self._clock()
        self._failure_times.append(now)
        count = self._prune_failures(now)
        if count < self._failure_budget():
            return
        self._is_solving_paused = True
        message = SOLVING_PAUSED_MESSAGE.format(count=count, window_min=general.failure_window_s / 60)
        self._info(message, EventKind.FAILED)
        send_telegram_alert(self._config.alert, message)
        send_webhook(self._config.alert, message)
        if general.sound_alert:
            beep(self._config.alert.beep_count)

    def _try_resume_solving(self) -> bool:
        """True (and auto-solving back on) once enough failed episodes have aged out of failure_window_s."""
        if self._prune_failures(self._clock()) >= self._failure_budget():
            return False
        self._is_solving_paused = False
        self._info(SOLVING_RESUMED_MESSAGE)
        send_telegram_alert(self._config.alert, SOLVING_RESUMED_MESSAGE)
        return True

    def _send_episode_alert(self, snapshot: CaptchaSnapshot) -> None:
        if not is_telegram_configured(self._config.alert):
            return
        fx, fy = int(round(snapshot.origin[0])), int(round(snapshot.origin[1]))
        fh, fw = snapshot.frame.shape[:2]
        screen = self._driver.capture_screen()
        if screen is not None:
            win_x, win_y = self._driver.last_capture_origin
            rel_x = int(round(snapshot.origin[0] - win_x))
            rel_y = int(round(snapshot.origin[1] - win_y))
            tg_image = annotate_alert_box(screen, rel_x, rel_y, fw, fh)
            capture_size: tuple[int, int] | None = (screen.shape[1], screen.shape[0])
        else:
            tg_image = snapshot.frame
            capture_size = None
        tg_msg = f"{EVENT_SOLVE_ALERT_PREFIX}\n{format_box_coords(fx, fy, fw, fh, capture_size)}"
        send_telegram_alert(self._config.alert, tg_msg, tg_image)

    def _handle_episode(self, stop_event: threading.Event) -> bool:
        snapshot = self._find_captcha()
        if snapshot is None:
            return False
        self._send_episode_alert(snapshot)
        return self._solve_snapshot_episode(snapshot, stop_event)

    def _solve_snapshot_episode(self, snapshot: CaptchaSnapshot, stop_event: threading.Event) -> bool:
        general = self._config.general
        last_type = CaptchaType.UNKNOWN
        has_acted = False
        for attempt in range(1, general.max_retries + 1):
            outcome, last_type = self._attempt(snapshot, attempt)
            if outcome == AttemptOutcome.ABORTED:
                break
            has_acted = has_acted or outcome == AttemptOutcome.EXECUTED
            if outcome == AttemptOutcome.DRY_RUN:
                self._emit(PipelineEvent(EventKind.INFO, "", clear_highlight=True))
                stop_event.wait(general.cooldown_after_fail_s)
                return True
            if stop_event.wait(general.verify_delay_s):
                self._emit(PipelineEvent(EventKind.INFO, "", clear_highlight=True))
                return True
            next_snapshot = self._find_captcha()
            if next_snapshot is None:
                # Gone once may just be TikTok reloading the picture: it must still be gone a moment later
                if stop_event.wait(general.verify_confirm_s):
                    self._emit(PipelineEvent(EventKind.INFO, "", clear_highlight=True))
                    return True
                next_snapshot = self._find_captcha()
            if next_snapshot is None:
                self._record_result(last_type, is_solved=True)
                return True
            # Compare the classifier's verdicts, not the type that was executed: a rotate guess that fell back to
            # slide reads as rotate again on the same picture, and counting that flip as a pass hid every failure.
            classified_type = self._last_classified_type
            next_type = self._classifier.classify(next_snapshot, self._forced_type).captcha_type
            if CaptchaType.UNKNOWN not in (classified_type, next_type) and next_type != classified_type:
                # A captcha of another kind appeared right away: the previous one passed and a new one began
                self._record_result(last_type, is_solved=True)
                self._send_episode_alert(next_snapshot)
                return self._solve_snapshot_episode(next_snapshot, stop_event)
            self._info(f"Lần {attempt} chưa qua, thử lại...", EventKind.RETRY, last_type)
            snapshot = next_snapshot
        self._record_result(last_type, is_solved=False)
        if has_acted:
            self._count_failure()
        if not self._is_solving_paused:
            stop_event.wait(general.cooldown_after_fail_s)
        return True

    def _record_result(self, captcha_type: CaptchaType, is_solved: bool) -> None:
        stats = self._stats.get(captcha_type)
        if stats is not None:
            if is_solved:
                stats.solved += 1
            else:
                stats.failed += 1
        self._publish_stats()
        if is_solved:
            msg = f"✅ Đã giải xong {captcha_type.label}"
            self._info(msg, EventKind.SOLVED, captcha_type)
            if is_telegram_configured(self._config.alert):
                send_telegram_alert(self._config.alert, msg)
            return
        msg = f"❌ Bỏ cuộc {captcha_type.label} — cần xử lý tay"
        self._info(msg, EventKind.FAILED, captcha_type)
        if is_telegram_configured(self._config.alert):
            send_telegram_alert(self._config.alert, msg)
        if self._config.general.sound_alert:
            play_alert()

    def _save_debug(self, snapshot: CaptchaSnapshot, tag: str, plan: SolvePlan | None = None) -> None:
        if self._config.general.save_debug:
            save_debug_snapshot(snapshot, tag, plan)

    def _attempt(self, snapshot: CaptchaSnapshot, attempt: int) -> tuple[AttemptOutcome, CaptchaType]:
        snapshot = self._anchor_layout(snapshot)
        save_live_crop(snapshot)
        classification = self._classifier.classify(snapshot, self._forced_type)
        captcha_type = classification.captcha_type
        if snapshot.modal_box is not None:
            save_tight_crop_debug(snapshot, captcha_type)
        self._last_classified_type = captcha_type
        highlight_box: tuple[int, int, int, int] | None = None
        if self._config.general.mode == RunMode.DESKTOP.value:
            highlight_box = (
                int(round(snapshot.origin[0])),
                int(round(snapshot.origin[1])),
                int(snapshot.frame.shape[1]),
                int(snapshot.frame.shape[0]),
            )
        self._emit(
            PipelineEvent(
                EventKind.DETECTED,
                f"[Lần {attempt}] {captcha_type.label} ({classification.confidence:.0%}: {classification.reason})",
                captcha_type,
                preview=draw_plan(snapshot, None),
                highlight_box=highlight_box,
            )
        )
        solver = self._solvers.get(captcha_type)
        if solver is None:
            self._info("Không nhận diện được loại captcha", EventKind.ERROR, captcha_type)
            self._save_debug(snapshot, captcha_type.value)
            return AttemptOutcome.ABORTED, captcha_type

        self._stats[captcha_type].attempts += 1
        try:
            plan = self._solve(solver, snapshot)
        except SolverError as error:
            fallback_type = self._slider_fallback(classification, snapshot)
            if fallback_type is None:
                self._info(f"Không giải được: {error}", EventKind.ERROR, captcha_type)
                self._save_debug(snapshot, f"{captcha_type.value}-error")
                return AttemptOutcome.ABORTED, captcha_type
            self._info(f"{captcha_type.label} không giải được ({error}) — thử {fallback_type.label}", captcha_type=fallback_type)
            self._save_debug(snapshot, f"{captcha_type.value}-error")
            captcha_type = fallback_type
            self._stats[captcha_type].attempts += 1
            try:
                plan = self._solve(self._solvers[captcha_type], snapshot)
            except SolverError as fallback_error:
                self._info(f"Không giải được: {fallback_error}", EventKind.ERROR, captcha_type)
                self._save_debug(snapshot, f"{captcha_type.value}-error")
                return AttemptOutcome.ABORTED, captcha_type

        plan = nudge_slide_plan(plan, attempt, self._config.solver.slide_retry_nudge_px)
        self._emit(PipelineEvent(EventKind.PLAN, f"[{plan.source.value}] {plan.detail}", captcha_type, draw_plan(snapshot, plan)))
        self._save_debug(snapshot, f"{captcha_type.value}-plan", plan)
        if self._config.general.dry_run:
            self._info("Dry-run: không di chuột", captcha_type=captcha_type)
            return AttemptOutcome.DRY_RUN, captcha_type

        raise_if_stopped(self._is_stopping)  # the API answer may arrive after Stop: never move the mouse then
        coord_trace = format_coord_trace(snapshot, plan)
        solve_log = f"[SOLVE_START] -> [TYPE: {captcha_type.value}] -> [RESULT: {plan.detail}] -> {coord_trace}"
        LOGGER.info(solve_log)
        self._info(solve_log, captcha_type=captcha_type)
        drag_log = format_drag_log(captcha_type, snapshot, plan)
        if drag_log is not None:
            LOGGER.info(drag_log)
            self._info(drag_log, captcha_type=captcha_type)
        self._driver.prepare_for_action()
        mouse = HumanMouse(self._driver.mouse_backend(), self._config.mouse, sleep=interruptible_sleep(self._stop_event))
        execute_plan(plan, snapshot, mouse, self._slide_retarget(snapshot, plan))
        self._info(f"[EXEC_DONE] {captcha_type.label}", captcha_type=captcha_type)
        return AttemptOutcome.EXECUTED, captcha_type


    def _anchor_layout(self, snapshot: CaptchaSnapshot) -> CaptchaSnapshot:
        if snapshot.modal_box is None:
            return snapshot  # web: the DOM gives exact boxes
        anchor = anchor_live_layout(snapshot)
        layout = anchor.snapshot.layout
        parts = []
        if layout.slider_track is not None and layout.slider_handle is not None:
            handle = layout.slider_handle
            parts.append(
                f"nút '>' ({anchor.slider_source}) {handle.to_list()} tâm=({handle.center[0]:.1f}, {handle.center[1]:.1f}) "
                f"track={layout.slider_track.to_list()} max_travel={max_travel_px(layout.slider_track, handle):.0f}px"
            )
        image = layout.image.to_list() if layout.image is not None else None
        parts.append(f"canvas={'tight' if anchor.is_canvas_tight else 'detector'} {image}")
        message = f"[LAYOUT_ANCHOR] {' | '.join(parts)}"
        LOGGER.info(message)
        self._info(message)
        return anchor.snapshot

    def _slide_retarget(self, snapshot: CaptchaSnapshot, plan: SolvePlan) -> Callable[[float], float | None] | None:
        """Mid-drag re-aim for a puzzle slide: measure how far the piece moved per handle px, aim the rest."""
        drag = plan.drag
        if drag is None or drag.piece_box is None or drag.piece_distance is None:
            return None
        piece_box, piece_distance = drag.piece_box, drag.piece_distance

        def retarget(handle_moved: float) -> float | None:
            ratio = self._measure_slide_ratio(snapshot, piece_box, handle_moved)
            if ratio is None:
                ratio = self._slide_ratio_measured  # a page keeps its ratio: reuse the last good measurement
                if ratio is None:
                    LOGGER.info("[SLIDE_CALIB] không đo được, giữ khoảng kéo %.1fpx", drag.distance)
                    return None
            else:
                self._slide_ratio_measured = ratio
            total = piece_distance / ratio
            self._info(f"[SLIDE_CALIB] mảnh ghép đi {ratio:.3f}px / 1px nút kéo → kéo tổng {total:.1f}px (dự kiến {drag.distance:.1f}px)")
            return total

        return retarget

    def _measure_slide_ratio(self, snapshot: CaptchaSnapshot, piece_box: Box, handle_moved: float) -> float | None:
        screen = self._driver.capture_screen()
        if screen is None:
            return None
        cap_x, cap_y = self._driver.last_capture_origin
        dx = int(round(snapshot.origin[0] - cap_x))
        dy = int(round(snapshot.origin[1] - cap_y))
        frame_h, frame_w = snapshot.frame.shape[:2]
        if dx < 0 or dy < 0 or dy + frame_h > screen.shape[0] or dx + frame_w > screen.shape[1]:
            return None
        after = screen[dy : dy + frame_h, dx : dx + frame_w]
        shift = find_piece_shift(snapshot.frame, piece_box, after, max_search_shift(handle_moved))
        ratio = piece_per_handle_ratio(shift, handle_moved)
        LOGGER.info("[SLIDE_CALIB] handle=%.1fpx shift=%s ratio=%s", handle_moved, shift, ratio)
        return ratio

    @staticmethod
    def _solve(solver: CaptchaSolver, snapshot: CaptchaSnapshot) -> SolvePlan:
        plan = solver.solve(snapshot)
        if plan.drag is not None and abs(plan.drag.distance) < MIN_DRAG_DISTANCE_PX:
            raise SolverError(f"khoảng kéo {plan.drag.distance:.1f}px quá ngắn")
        return plan

    def _slider_fallback(self, classification: Classification, snapshot: CaptchaSnapshot) -> CaptchaType | None:
        """The other slider type, only when the type was guessed from the picture (not forced / DOM)."""
        if classification.confidence >= CONFIDENCE_DOM_HINT or not snapshot.layout.has_slider:
            return None
        fallback_type = SLIDER_FALLBACK_TYPE.get(classification.captcha_type)
        return fallback_type if fallback_type in self._solvers else None


@dataclass
class OfflineReport:
    lines: list[str] = field(default_factory=list)
    annotated: np.ndarray | None = None


def analyze_image_file(path: Path, config: AppConfig) -> OfflineReport:
    """Run detect + classify + solve on a saved screenshot. Never moves the mouse."""
    report = OfflineReport()
    image = read_image(path)
    if image is None:
        report.lines.append(f"Không đọc được ảnh: {path}")
        return report
    presence_panel = find_presence_check(image)
    if presence_panel is not None:
        report.lines.append(f"Hộp xác minh LIVE (nền tối): {presence_panel} — chế độ báo động sẽ kêu")
    detected = CaptchaDetector().detect(image, use_whole_capture=True)
    if detected is None:
        report.lines.append("Không phát hiện captcha (thiếu vùng ảnh + thanh trượt/nút xác nhận)")
        report.annotated = image
        return report

    dialog, layout = detected
    snapshot = CaptchaSnapshot(frame=dialog.crop(image).copy(), origin=(float(dialog.x), float(dialog.y)), layout=layout)
    classification = CaptchaClassifier(OptionalOcr()).classify(snapshot, parse_forced_type(config.general.force_type))
    report.lines.append(f"Hộp thoại: {dialog.to_list()} | Loại: {classification.captcha_type.label} ({classification.reason})")
    solver = create_solver_registry(config).get(classification.captcha_type)
    plan = None
    if solver is None:
        report.lines.append("Không có solver cho loại này")
    else:
        try:
            plan = solver.solve(snapshot)
            report.lines.append(f"Kế hoạch [{plan.source.value}]: {plan.detail}")
        except SolverError as error:
            report.lines.append(f"Solver lỗi: {error}")
    report.annotated = draw_plan(snapshot, plan)
    return report
