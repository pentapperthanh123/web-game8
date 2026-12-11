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
from core.debug_artifacts import draw_plan, read_image, save_debug_snapshot
from core.detector import CaptchaDetector, analyze_layout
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


LOGGER = logging.getLogger(__name__)
EVENT_SOLVE_ALERT_PREFIX = "🛡️ Phát hiện & đang giải Captcha"
LIVE_CROP_FILENAME = "live_crop.png"
# Proportional geometry of TikTok LIVE Studio's 362x553 modal when pixel-contour layout is incomplete.
MODAL_CANVAS_X_RANGE = (0.06, 0.94)
MODAL_CANVAS_Y_RANGE = (0.42, 0.78)
MODAL_CONTROL_Y_CENTER = 0.85
MODAL_CONTROL_HALF_H = 0.04
MODAL_SLIDER_HANDLE_WIDTH = 0.16  # left edge 0.06 + 0.08 = 0.14*w center
# The grey ">" thumb of "Slide to complete" in that modal. The detector can take the strip under a rotate picture
# for the slider (drag started on the picture), so the thumb is looked for in its own band before every drag.
MODAL_REFERENCE_SIZE = (362, 553)
THUMB_BAND_Y_RANGE = (0.80, 0.90)  # of modal height
THUMB_GRAY_RANGE = (95, 135)
THUMB_NOMINAL_SIZE_PX = (42, 36)  # at MODAL_REFERENCE_SIZE, scaled with the modal
THUMB_SIZE_TOLERANCE = (0.6, 1.6)  # measured thumb / nominal size, each axis (seen: 54x38)
THUMB_MIN_FILL = 0.6  # a solid block; the ">" glyph only punches a small hole
THUMB_MAX_CENTER_X_FRACTION = 0.5  # the thumb rests at the left end of the bar
MODAL_THUMB_CENTER = (0.145, 0.855)  # proportional fallback when OpenCV does not find the thumb
TRACK_ROW_MIN_DIFF = 8  # bar vs. modal background, grey levels (seen: 51 vs 38)
TRACK_ROW_MAX_GAP_PX = 4  # a thin divider between thumb and bar
TRACK_BACKGROUND_PROBE_PX = 4  # background sample just left of the thumb


def locate_slider_thumb(modal_bgr: np.ndarray) -> Box | None:
    """The grey ">" thumb (modal coordinates) in the 80..90% band of the modal, or None."""
    modal_h, modal_w = modal_bgr.shape[:2]
    top = int(modal_h * THUMB_BAND_Y_RANGE[0])
    bottom = int(modal_h * THUMB_BAND_Y_RANGE[1])
    if bottom <= top:
        return None
    band = cv2.cvtColor(modal_bgr[top:bottom], cv2.COLOR_BGR2GRAY)
    mask = cv2.inRange(band, THUMB_GRAY_RANGE[0], THUMB_GRAY_RANGE[1])
    count, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    nominal_w = THUMB_NOMINAL_SIZE_PX[0] * modal_w / MODAL_REFERENCE_SIZE[0]
    nominal_h = THUMB_NOMINAL_SIZE_PX[1] * modal_h / MODAL_REFERENCE_SIZE[1]
    low, high = THUMB_SIZE_TOLERANCE
    best: Box | None = None
    for x, y, w, h, area in stats[1:count]:
        if x + w / 2 > modal_w * THUMB_MAX_CENTER_X_FRACTION:
            continue
        if not (low <= w / nominal_w <= high and low <= h / nominal_h <= high):
            continue
        if area < THUMB_MIN_FILL * w * h:
            continue
        candidate = Box(int(x), int(y) + top, int(w), int(h))
        if best is None or candidate.x < best.x:
            best = candidate
    return best


def find_track_right(modal_bgr: np.ndarray, thumb: Box) -> int:
    """Right end of the bar on the thumb's centre row; symmetric margins when the bar cannot be told apart."""
    modal_w = modal_bgr.shape[1]
    fallback = max(thumb.right + 1, modal_w - thumb.x)
    row = cv2.cvtColor(modal_bgr[thumb.y + thumb.h // 2 : thumb.y + thumb.h // 2 + 1], cv2.COLOR_BGR2GRAY)[0].astype(np.int16)
    background = int(row[max(0, thumb.x - TRACK_BACKGROUND_PROBE_PX)])
    right, gap = thumb.right, 0
    for x in range(thumb.right, modal_w):
        if abs(int(row[x]) - background) >= TRACK_ROW_MIN_DIFF:
            right, gap = x + 1, 0
        else:
            gap += 1
            if gap > TRACK_ROW_MAX_GAP_PX:
                break
    return right if right - thumb.right >= thumb.w else fallback


def proportional_thumb(modal_w: int, modal_h: int) -> Box:
    w = int(round(THUMB_NOMINAL_SIZE_PX[0] * modal_w / MODAL_REFERENCE_SIZE[0]))
    h = int(round(THUMB_NOMINAL_SIZE_PX[1] * modal_h / MODAL_REFERENCE_SIZE[1]))
    cx, cy = MODAL_THUMB_CENTER[0] * modal_w, MODAL_THUMB_CENTER[1] * modal_h
    return Box(int(round(cx - w / 2)), int(round(cy - h / 2)), w, h)


def align_live_slider(snapshot: CaptchaSnapshot) -> tuple[CaptchaSnapshot, str]:
    """LIVE Studio modal (desktop) with a slider: put handle and track on the real "Slide to complete" bar.

    Slide and rotate share this, so both start the drag on the same ">" centre. Returns (snapshot, source):
    "opencv" (thumb found), "proportional" (fallback at 0.145w, 0.855h) or "detector" (layout kept).
    """
    layout = snapshot.layout
    if snapshot.modal_box is None or not layout.has_slider:
        return snapshot, "detector"
    frame = snapshot.frame
    modal_h, modal_w = frame.shape[:2]
    thumb = locate_slider_thumb(frame)
    source = "opencv"
    if thumb is None:
        handle_y = layout.slider_handle.center[1] / modal_h if layout.slider_handle is not None else 0.0
        if THUMB_BAND_Y_RANGE[0] <= handle_y <= THUMB_BAND_Y_RANGE[1]:
            return snapshot, "detector"  # the detector already sits on the bar
        thumb = proportional_thumb(modal_w, modal_h)
        track_right = modal_w - thumb.x
        source = "proportional"
    else:
        track_right = find_track_right(frame, thumb)
    track = Box(thumb.x, thumb.y, max(thumb.w + 1, track_right - thumb.x), thumb.h)
    aligned = replace(layout, slider_track=track, slider_handle=thumb)
    return replace(snapshot, layout=aligned), source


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
        save_live_crop(snapshot)
        snapshot = self._align_slider(snapshot)
        classification = self._classifier.classify(snapshot, self._forced_type)
        captcha_type = classification.captcha_type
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


    def _align_slider(self, snapshot: CaptchaSnapshot) -> CaptchaSnapshot:
        aligned, source = align_live_slider(snapshot)
        if aligned is snapshot:
            return snapshot
        old_handle, new_handle = snapshot.layout.slider_handle, aligned.layout.slider_handle
        new_track = aligned.layout.slider_track
        assert old_handle is not None and new_handle is not None and new_track is not None
        message = (
            f"[SLIDER_ALIGN] nút '>' ({source}): {new_handle.to_list()} tâm=({new_handle.center[0]:.1f}, "
            f"{new_handle.center[1]:.1f}) thay cho {old_handle.to_list()}; track={new_track.to_list()}"
        )
        LOGGER.info(message)
        self._info(message)
        return aligned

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
