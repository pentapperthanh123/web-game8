"""Main CustomTkinter window (dark mode).

Threading: the pipeline runs on one daemon worker thread and only ever talks to
the UI through self._events (a queue drained by Tk's after() loop).
"""

from __future__ import annotations

import logging
import os
import queue
import threading
from pathlib import Path
from tkinter import filedialog

import customtkinter as ctk

from core.config import AppConfig, ProviderConfig, load_config, save_config
from core.constants import DEBUG_DIR, RunMode
from core.classifier import CaptchaClassifier
from core.ocr import OptionalOcr
from core.pipeline import CaptchaPipeline, EventKind, PipelineEvent, analyze_image_file
from core.telegram_alert import TEST_MESSAGE as TELEGRAM_TEST_MESSAGE, deliver as deliver_telegram, is_telegram_configured
from drivers import create_driver
from drivers.base import DriverError
from drivers.web_driver import launch_browser_with_cdp
from ui import strings
from ui.highlight_overlay import HighlightOverlay
from ui.panels import LogPanel, SettingInvalidError, SettingsPanel, StatsPanel
from ui.performance import apply_ctk_performance_tweaks
from ui.provider_dialog import ProviderDialog
from ui.roi_picker import RoiPicker
from ui.simulator_window import SIMULATOR_WINDOW_TITLE, CaptchaSimulatorWindow
from ui.tiktok_panel import TikTokPanel

LOGGER = logging.getLogger(__name__)
WINDOW_WIDTH_PX = 460
WINDOW_HEIGHT_PX = 760
CONTROL_WINDOW_HEIGHT_PX = 410
LOG_WINDOW_HEIGHT_PX = 540
SCREEN_BOTTOM_RESERVE_PX = 70  # taskbar + title bar on laptop/remote screens
MIN_WINDOW_HEIGHT_PX = 580
EVENT_POLL_MS = 200
AUTOSTART_DELAY_MS = 1500
CONTROL_BUTTONS_PER_ROW = 2
START_BUTTON_HEIGHT_PX = 38
ACTION_BUTTON_HEIGHT_PX = 30
STATUS_MAX_CHARS = 140
STATUS_FONT = ("Segoe UI", 12)
SECTION_FONT = ("Segoe UI", 13, "bold")
SIM_VERIFY_MARGIN_S = 1.5  # new simulated captcha only after the pipeline's two verify screenshots
PAD_PX = 8
APPEARANCE_MODE = "dark"
COLOR_THEME = "blue"
STOP_BUTTON_COLOR = "#b3261e"

EVENT_ICONS: dict[EventKind, str] = {
    EventKind.INFO: "ℹ️",
    EventKind.DETECTED: "🔎",
    EventKind.PLAN: "🧭",
    EventKind.SOLVED: "🎉",
    EventKind.RETRY: "🔁",
    EventKind.FAILED: "🚨",
    EventKind.ERROR: "⚠️",
    EventKind.PROVIDER: "",  # pool messages carry their own 🔑 / 🔀 icon
}


def simulator_warnings(config: AppConfig) -> list[str]:
    """Settings that would stop the pipeline from solving the simulator window."""
    warnings: list[str] = []
    if config.general.mode != RunMode.DESKTOP.value:
        warnings.append(strings.LOG_SIM_WARN_MODE)
    if config.general.alert_only:
        warnings.append(strings.LOG_SIM_WARN_ALERT_ONLY)
    if config.general.dry_run:
        warnings.append(strings.LOG_SIM_WARN_DRY_RUN)
    if config.general.require_prompt_text and not CaptchaClassifier(OptionalOcr()).can_read_prompt:
        warnings.append(strings.LOG_SIM_WARN_NO_OCR)
    if config.desktop.roi:
        warnings.append(strings.LOG_SIM_WARN_ROI)
    keyword = config.desktop.window_title_keyword.strip()
    if keyword.lower() not in SIMULATOR_WINDOW_TITLE.lower():
        warnings.append(strings.LOG_SIM_WARN_KEYWORD.format(keyword=keyword, title=SIMULATOR_WINDOW_TITLE))
    if not config.usable_providers:
        warnings.append(strings.LOG_SIM_NO_PROVIDER)
    return warnings


class AppWindow(ctk.CTk):
    def __init__(self) -> None:
        apply_ctk_performance_tweaks()
        ctk.set_appearance_mode(APPEARANCE_MODE)
        ctk.set_default_color_theme(COLOR_THEME)
        super().__init__()
        self.title(strings.WINDOW_TITLE)
        # Fixed size: every CTk widget is canvas-drawn, so a resizable window would
        # redraw ~60 widgets on every pixel of a drag-resize.
        self._window_height = max(MIN_WINDOW_HEIGHT_PX, min(WINDOW_HEIGHT_PX, self.winfo_screenheight() - SCREEN_BOTTOM_RESERVE_PX))
        self.geometry(f"{WINDOW_WIDTH_PX}x{CONTROL_WINDOW_HEIGHT_PX}")
        self.resizable(False, False)
        self._config = load_config()
        self._events: queue.Queue[PipelineEvent] = queue.Queue()
        self._highlight = HighlightOverlay(self)
        self._stop_event = threading.Event()
        self._worker: threading.Thread | None = None
        self._was_running = False
        self._provider_dialog: ProviderDialog | None = None
        self._simulator: CaptchaSimulatorWindow | None = None

        self.grid_columnconfigure(0, weight=1)
        self.grid_rowconfigure(1, weight=1)

        self._tab_switch = ctk.CTkSegmentedButton(
            self,
            values=[strings.TAB_CONTROL, strings.TAB_SETTINGS, strings.TAB_LOG],
            command=self._switch_tab,
            height=30,
        )
        self._tab_switch.set(strings.TAB_CONTROL)
        self._tab_switch.grid(row=0, column=0, sticky="ew", padx=PAD_PX, pady=(PAD_PX, 0))

        self._control_view = ctk.CTkFrame(self, fg_color="transparent")
        self._control_view.grid(row=1, column=0, sticky="nsew", padx=PAD_PX, pady=PAD_PX)
        self._control_view.grid_columnconfigure(0, weight=1)

        self._settings_view = ctk.CTkFrame(self, fg_color="transparent")
        self._settings_view.grid_columnconfigure(0, weight=1)

        self._log_view = ctk.CTkFrame(self, fg_color="transparent")
        self._log_view.grid_columnconfigure(0, weight=1)
        self._log_view.grid_rowconfigure(0, weight=1)

        # LogPanel stays hidden in its own tab by default; status line still shows the latest event.
        self._log = LogPanel(self._log_view, on_line=self._show_status)
        self._log.grid(row=0, column=0, sticky="nsew")

        self._build_action_panel(self._control_view).grid(row=0, column=0, sticky="ew")
        self._tiktok = TikTokPanel(self._control_view, self._config.tiktok, on_log=self._log.append)
        self._tiktok.grid(row=1, column=0, sticky="ew", pady=(PAD_PX, 0))

        self._settings = SettingsPanel(
            self._settings_view,
            on_pick_roi=self._pick_roi,
            on_clear_roi=self._clear_roi,
            on_manage_providers=self._manage_providers,
        )
        self._settings.grid(row=0, column=0, sticky="ew")
        self._settings.load(self._config)
        self._build_extra_tools(self._settings_view).grid(row=1, column=0, sticky="ew", pady=(PAD_PX, 0))
        self._stats = StatsPanel(self._settings_view)
        self._stats.grid(row=2, column=0, sticky="ew", pady=(PAD_PX, 0))

        self._views: dict[str, tuple[ctk.CTkFrame, int]] = {
            strings.TAB_CONTROL: (self._control_view, CONTROL_WINDOW_HEIGHT_PX),
            strings.TAB_SETTINGS: (self._settings_view, self._window_height),
            strings.TAB_LOG: (self._log_view, min(LOG_WINDOW_HEIGHT_PX, self._window_height)),
        }

        self.protocol("WM_DELETE_WINDOW", self._on_close)
        self.after(EVENT_POLL_MS, self._drain_events)
        if self._config.general.autostart:
            self.after(AUTOSTART_DELAY_MS, self._autostart)

    # ---------- layout ----------
    def _build_action_panel(self, master: ctk.CTkFrame) -> ctk.CTkFrame:
        """Primary and frequent actions surfaced cleanly for mobile/remote control."""
        panel = ctk.CTkFrame(master)
        self._start_button = ctk.CTkButton(
            panel, text=strings.BUTTON_START, command=self._toggle_loop, height=START_BUTTON_HEIGHT_PX, font=SECTION_FONT
        )
        self._start_button_color = self._start_button.cget("fg_color")
        self._start_button.grid(
            row=0, column=0, columnspan=CONTROL_BUTTONS_PER_ROW, sticky="ew", padx=PAD_PX, pady=(PAD_PX, PAD_PX // 2)
        )
        actions = (
            (strings.BUTTON_RUN_ONCE, self._run_once),
            (strings.BUTTON_PICK_ROI_QUICK, self._pick_roi),
            (strings.BUTTON_TEST_TELEGRAM, self._test_telegram),
            (strings.BUTTON_SAVE, self._save),
            (strings.BUTTON_OPEN_DEBUG, self._open_debug_dir),
            (strings.BUTTON_TEST_IMAGE, self._test_image),
        )
        for index, (label, command) in enumerate(actions):
            row, column = divmod(index, CONTROL_BUTTONS_PER_ROW)
            panel.grid_columnconfigure(column, weight=1, uniform="action")
            ctk.CTkButton(panel, text=label, command=command, height=ACTION_BUTTON_HEIGHT_PX, fg_color="gray30").grid(
                row=row + 1,
                column=column,
                sticky="ew",
                padx=(PAD_PX if column == 0 else PAD_PX // 2, PAD_PX // 2 if column == 0 else PAD_PX),
                pady=(0, PAD_PX // 2),
            )
        status_row = 1 + (len(actions) + CONTROL_BUTTONS_PER_ROW - 1) // CONTROL_BUTTONS_PER_ROW
        self._status = ctk.CTkLabel(
            panel,
            text=strings.STATUS_IDLE,
            font=STATUS_FONT,
            anchor="w",
            justify="left",
            wraplength=WINDOW_WIDTH_PX - 4 * PAD_PX,
        )
        self._status.grid(
            row=status_row, column=0, columnspan=CONTROL_BUTTONS_PER_ROW, sticky="ew", padx=PAD_PX, pady=(0, PAD_PX // 2)
        )
        return panel

    def _build_extra_tools(self, master: ctk.CTkFrame) -> ctk.CTkFrame:
        bar = ctk.CTkFrame(master, fg_color="transparent")
        for col, (label, cmd) in enumerate(
            ((strings.BUTTON_LAUNCH_CHROME, self._launch_chrome), (strings.BUTTON_SIMULATOR, self._open_simulator))
        ):
            bar.grid_columnconfigure(col, weight=1, uniform="extra")
            ctk.CTkButton(bar, text=label, command=cmd, height=ACTION_BUTTON_HEIGHT_PX, fg_color="gray30").grid(
                row=0, column=col, sticky="ew", padx=(0 if col == 0 else PAD_PX // 2, 0)
            )
        return bar

    def _switch_tab(self, tab: str) -> None:
        target = self._views.get(tab, self._views[strings.TAB_CONTROL])
        for frame, _height in self._views.values():
            frame.grid_remove()
        target_frame, target_height = target
        target_frame.grid(row=1, column=0, sticky="nsew", padx=PAD_PX, pady=PAD_PX)
        self.geometry(f"{WINDOW_WIDTH_PX}x{target_height}")

    def _show_status(self, line: str) -> None:
        text = line if len(line) <= STATUS_MAX_CHARS else f"{line[:STATUS_MAX_CHARS]}…"
        self._status.configure(text=text)

    # ---------- config ----------
    def _collect_config(self) -> AppConfig | None:
        try:
            self._config = self._settings.apply_to(self._config)
        except SettingInvalidError as error:
            self._log.append(f"{EVENT_ICONS[EventKind.ERROR]} {error}")
            return None
        self._config.tiktok.username = self._tiktok.username
        self._tiktok.set_server_url(self._config.tiktok.server_url)
        return self._config

    def _save(self) -> None:
        config = self._collect_config()
        if config is None:
            return
        save_config(config)
        self._log.append(strings.LOG_SAVED)

    def _manage_providers(self) -> None:
        if self._provider_dialog is not None and self._provider_dialog.winfo_exists():
            self._provider_dialog.lift()
            return
        self._provider_dialog = ProviderDialog(
            self, self._config.providers, self._config.api, on_save=self._save_providers
        )

    def _save_providers(self, providers: list[ProviderConfig]) -> None:
        """Providers hold secrets, so they are persisted right away (config.local.json is gitignored)."""
        self._config.providers = providers
        save_config(self._config)
        self._settings.show_providers(providers)
        self._log.append(strings.LOG_PROVIDERS_SAVED.format(count=len(providers)))

    def _pick_roi(self) -> None:
        roi = RoiPicker(self).pick()
        if roi is None:
            return
        self._config.desktop.roi = roi.to_list()
        self._settings.show_roi(roi)
        self._log.append(strings.LOG_ROI_SET.format(roi=roi.to_list()))

    def _clear_roi(self) -> None:
        self._config.desktop.roi = None
        self._settings.show_roi(None)
        self._log.append(strings.LOG_ROI_CLEARED)

    # ---------- worker ----------
    @property
    def _is_running(self) -> bool:
        """A worker told to stop counts as stopped: it may still finish an HTTP call, but it never acts again."""
        return self._worker is not None and self._worker.is_alive() and not self._stop_event.is_set()

    def _toggle_loop(self) -> None:
        if self._is_running:
            self._request_stop()
            return
        self._spawn_worker(is_single_pass=False)

    def _request_stop(self) -> None:
        self._stop_event.set()
        self._highlight.hide()
        self._log.append(strings.LOG_STOPPED)
        self._sync_start_button()

    def _autostart(self) -> None:
        self._log.append(strings.LOG_AUTOSTART)
        self._spawn_worker(is_single_pass=False)

    def _run_once(self) -> None:
        self._spawn_worker(is_single_pass=True)

    def _spawn_worker(self, is_single_pass: bool) -> None:
        if self._is_running:
            self._log.append(strings.LOG_ALREADY_RUNNING)
            return
        config = self._collect_config()
        if config is None:
            return
        self._stop_event = threading.Event()
        self._worker = threading.Thread(
            target=self._worker_main, args=(config, self._stop_event, is_single_pass), daemon=True
        )
        self._worker.start()
        self._sync_start_button()

    def _worker_main(self, config: AppConfig, stop_event: threading.Event, is_single_pass: bool) -> None:
        try:
            pipeline = CaptchaPipeline(config, create_driver(config), self._events.put)
            pipeline.run(stop_event, is_single_pass=is_single_pass)
        except DriverError as error:
            self._events.put(PipelineEvent(EventKind.ERROR, str(error)))
        except Exception as error:  # last-resort boundary: a crash must reach the log, not vanish
            LOGGER.exception("Worker crashed")
            self._events.put(PipelineEvent(EventKind.ERROR, strings.LOG_WORKER_CRASHED.format(error=repr(error))))
        finally:
            if not stop_event.is_set():  # a user Stop was already logged when the button was clicked
                self._events.put(PipelineEvent(EventKind.INFO, strings.LOG_STOPPED))

    def _test_image(self) -> None:
        path = filedialog.askopenfilename(title=strings.TEST_IMAGE_DIALOG_TITLE, filetypes=strings.TEST_IMAGE_FILE_TYPES)
        config = self._collect_config()
        if not path or config is None:
            return
        self._log.append(strings.LOG_TEST_IMAGE_START.format(name=Path(path).name))
        threading.Thread(target=self._test_image_worker, args=(Path(path), config), daemon=True).start()

    def _test_image_worker(self, path: Path, config: AppConfig) -> None:
        report = analyze_image_file(path, config)
        for line in report.lines:
            self._events.put(PipelineEvent(EventKind.INFO, line))
        if report.annotated is not None:
            self._events.put(PipelineEvent(EventKind.DETECTED, path.name, preview=report.annotated))

    def _launch_chrome(self) -> None:
        config = self._collect_config()
        if config is None:
            return
        try:
            launch_browser_with_cdp(config.web)
        except (DriverError, OSError) as error:
            self._log.append(f"{EVENT_ICONS[EventKind.ERROR]} {error}")
            return
        self._log.append(strings.LOG_CHROME_LAUNCHED)

    def _open_simulator(self) -> None:
        if self._simulator is not None and self._simulator.winfo_exists():
            self._simulator.lift()
            return
        config = self._collect_config() or self._config
        pass_next_delay_s = config.general.verify_delay_s + config.general.verify_confirm_s + SIM_VERIFY_MARGIN_S
        self._simulator = CaptchaSimulatorWindow(self, pass_next_delay_s, on_log=self._log.append)
        self._log.append(strings.LOG_SIM_OPENED)
        for warning in simulator_warnings(config):
            self._log.append(warning)

    def _open_debug_dir(self) -> None:
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        os.startfile(DEBUG_DIR)  # type: ignore[attr-defined]  # Windows-only tool

    def _test_telegram(self) -> None:
        config = self._collect_config()
        if config is None:
            return
        if not is_telegram_configured(config.alert):
            self._log.append(strings.LOG_TELEGRAM_MISSING)
            return

        def worker() -> None:
            is_sent = deliver_telegram(config.alert, TELEGRAM_TEST_MESSAGE)
            msg = strings.LOG_TELEGRAM_OK if is_sent else strings.LOG_TELEGRAM_FAIL
            self._events.put(PipelineEvent(EventKind.INFO if is_sent else EventKind.ERROR, msg))

        threading.Thread(target=worker, daemon=True).start()

    # ---------- events ----------
    def _drain_events(self) -> None:
        while True:
            try:
                event = self._events.get_nowait()
            except queue.Empty:
                break
            self._render_event(event)
        self._sync_start_button()
        self.after(EVENT_POLL_MS, self._drain_events)

    def _sync_start_button(self) -> None:
        is_running = self._is_running
        if is_running == self._was_running:
            return
        self._was_running = is_running
        if is_running:
            self._start_button.configure(text=strings.BUTTON_STOP, fg_color=STOP_BUTTON_COLOR)
            return
        self._start_button.configure(text=strings.BUTTON_START, fg_color=self._start_button_color)

    def _render_event(self, event: PipelineEvent) -> None:
        if event.kind == EventKind.STATS and event.stats is not None:
            self._stats.update_stats(event.stats)
            return
        if event.highlight_box is not None:
            self._highlight.show(event.highlight_box)
        elif event.clear_highlight or event.kind in (EventKind.SOLVED, EventKind.FAILED, EventKind.ERROR):
            self._highlight.hide()
        if event.preview is not None:
            self._log.show_preview(event.preview)
        if event.message:
            self._log.append(f"{EVENT_ICONS.get(event.kind, '')} {event.message}".strip())

    def _on_close(self) -> None:
        self._stop_event.set()
        self._highlight.destroy()
        self._tiktok.stop()
        self.destroy()
