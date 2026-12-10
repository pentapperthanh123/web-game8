"""Sub-panels of the main window: settings (table-driven), stats, log + preview."""

from __future__ import annotations

import tkinter as tk
from dataclasses import dataclass
from enum import Enum
from typing import Any, Callable

import customtkinter as ctk
import cv2
import numpy as np
from PIL import Image

from core.config import AppConfig, ProviderConfig
from core.constants import FORCE_TYPE_AUTO, MonitorScope, RunMode
from core.types import SOLVABLE_CAPTCHA_TYPES, Box, CaptchaType
from ui import strings

LABEL_WIDTH_PX = 150
FIELD_WIDTH_PX = 240
NUMBER_LABEL_WIDTH_PX = 112
NUMBER_FIELD_WIDTH_PX = 82
NUMBER_PAIR_COLUMNS = 2  # numeric settings sit two to a row to keep the left column short
ROW_HEIGHT_PX = 26
SMALL_BUTTON_WIDTH_PX = 56
PAD_PX = 6
FIELD_PAD_Y_PX = 1
SWITCH_COLUMNS = 2
MAX_LOG_LINES = 400  # older lines are dropped so the Tk text widget stays cheap
SECTION_FONT = ("Segoe UI", 14, "bold")
LOG_FONT = ("Consolas", 12)
PREVIEW_MAX_WIDTH_PX = 400
PREVIEW_MAX_HEIGHT_PX = 140
SECRET_MASK_CHAR = "•"
LOG_END = "end"


class FieldKind(str, Enum):
    TEXT = "text"
    SECRET = "secret"
    FLOAT = "float"
    INT = "int"
    BOOL = "bool"
    CHOICE = "choice"


@dataclass(frozen=True)
class FieldSpec:
    section: str
    key: str
    label: str
    kind: FieldKind
    options: tuple[str, ...] = ()


FORCE_TYPE_OPTIONS = (FORCE_TYPE_AUTO, *(captcha_type.value for captcha_type in SOLVABLE_CAPTCHA_TYPES))

SETTINGS_FIELDS: tuple[FieldSpec, ...] = (
    FieldSpec("general", "mode", strings.FIELD_MODE, FieldKind.CHOICE, tuple(mode.value for mode in RunMode)),
    FieldSpec("desktop", "window_title_keyword", strings.FIELD_WINDOW_KEYWORD, FieldKind.TEXT),
    FieldSpec("web", "cdp_url", strings.FIELD_CDP_URL, FieldKind.TEXT),
    FieldSpec("general", "force_type", strings.FIELD_FORCE_TYPE, FieldKind.CHOICE, FORCE_TYPE_OPTIONS),
    FieldSpec("general", "scan_interval_s", strings.FIELD_SCAN_INTERVAL, FieldKind.FLOAT),
    FieldSpec("general", "verify_delay_s", strings.FIELD_VERIFY_DELAY, FieldKind.FLOAT),
    FieldSpec("general", "max_retries", strings.FIELD_MAX_RETRIES, FieldKind.INT),
    FieldSpec("general", "cooldown_after_fail_s", strings.FIELD_COOLDOWN, FieldKind.FLOAT),
    FieldSpec("solver", "slide_ratio", strings.FIELD_SLIDE_RATIO, FieldKind.FLOAT),
    FieldSpec("solver", "slide_retry_nudge_px", strings.FIELD_SLIDE_RETRY_NUDGE, FieldKind.FLOAT),
    FieldSpec("mouse", "speed_factor", strings.FIELD_SPEED, FieldKind.FLOAT),
    FieldSpec("general", "alert_only", strings.FIELD_ALERT_ONLY, FieldKind.BOOL),
    FieldSpec("general", "dry_run", strings.FIELD_DRY_RUN, FieldKind.BOOL),
    FieldSpec("general", "save_debug", strings.FIELD_SAVE_DEBUG, FieldKind.BOOL),
    FieldSpec("general", "sound_alert", strings.FIELD_SOUND, FieldKind.BOOL),
    FieldSpec("solver", "rotate_local_enabled", strings.FIELD_ROTATE_LOCAL, FieldKind.BOOL),
    FieldSpec("desktop", "activate_window", strings.FIELD_ACTIVATE_WINDOW, FieldKind.BOOL),
    FieldSpec("desktop", "fallback_full_screen", strings.FIELD_FALLBACK_FULL_SCREEN, FieldKind.BOOL),
    FieldSpec(
        "desktop",
        "capture_monitor",
        strings.FIELD_CAPTURE_MONITOR,
        FieldKind.CHOICE,
        tuple(scope.value for scope in MonitorScope),
    ),
    FieldSpec("general", "autostart", strings.FIELD_AUTOSTART, FieldKind.BOOL),
    FieldSpec("alert", "webhook_url", strings.FIELD_ALERT_WEBHOOK, FieldKind.SECRET),
    FieldSpec("alert", "telegram_bot_token", strings.FIELD_TELEGRAM_TOKEN, FieldKind.SECRET),
    FieldSpec("alert", "telegram_chat_id", strings.FIELD_TELEGRAM_CHAT_ID, FieldKind.TEXT),
    FieldSpec("tiktok", "server_url", strings.FIELD_TIKTOK_SERVER, FieldKind.TEXT),
    FieldSpec("tiktok", "auto_connect_on_launch", strings.FIELD_TIKTOK_AUTO_CONNECT, FieldKind.BOOL),
)

PARSERS: dict[FieldKind, Callable[[str], Any]] = {
    FieldKind.TEXT: str.strip,
    FieldKind.SECRET: str.strip,
    FieldKind.CHOICE: str,
    FieldKind.FLOAT: float,
    FieldKind.INT: int,
}


class SettingInvalidError(ValueError):
    def __init__(self, spec: FieldSpec, raw_value: str) -> None:
        super().__init__(strings.LOG_INVALID_SETTING.format(label=spec.label, value=raw_value))


def section_title(master: Any, text: str) -> ctk.CTkLabel:
    return ctk.CTkLabel(master, text=text, font=SECTION_FONT, anchor="w")


def describe_providers(providers: list[ProviderConfig]) -> str:
    usable = [provider for provider in providers if provider.is_usable]
    if not usable:
        return strings.PROVIDER_SUMMARY_NONE
    key_count = sum(len(provider.api_keys) for provider in usable)
    return strings.PROVIDER_SUMMARY.format(active=len(usable), total=len(providers), keys=key_count)


class SettingsPanel(ctk.CTkFrame):
    """Plain frame + one grid (no CTkScrollableFrame, no per-row sub-frames).

    Every CTk widget is canvas-drawn, so fewer widgets = faster first paint and no
    scroll-region recomputation; the window is fixed-size, so everything must fit.
    """

    def __init__(
        self,
        master: Any,
        on_pick_roi: Callable[[], None],
        on_clear_roi: Callable[[], None],
        on_manage_providers: Callable[[], None],
    ) -> None:
        super().__init__(master)
        self._variables: dict[FieldSpec, tk.Variable] = {}
        self.grid_columnconfigure(1, weight=1)
        self._provider_label = ctk.CTkLabel(self, text="", anchor="w")
        self._build_provider_row(0, on_manage_providers)
        next_row = 1
        for spec in SETTINGS_FIELDS:
            if spec.kind not in (FieldKind.BOOL, FieldKind.FLOAT, FieldKind.INT):
                self._add_value_field(spec, next_row)
                next_row += 1
        self._add_number_block(next_row)
        self._add_switches(next_row + 1)
        self._build_roi_row(next_row + 2, on_pick_roi, on_clear_roi)

    def _build_provider_row(self, row: int, on_manage_providers: Callable[[], None]) -> None:
        ctk.CTkButton(
            self, text=strings.BUTTON_MANAGE_PROVIDERS, command=on_manage_providers, width=LABEL_WIDTH_PX, height=ROW_HEIGHT_PX
        ).grid(row=row, column=0, sticky="w", padx=PAD_PX, pady=(PAD_PX, FIELD_PAD_Y_PX))
        self._provider_label.grid(row=row, column=1, sticky="w", padx=PAD_PX, pady=(PAD_PX, FIELD_PAD_Y_PX))

    def _add_value_field(self, spec: FieldSpec, row: int) -> None:
        ctk.CTkLabel(self, text=spec.label, width=LABEL_WIDTH_PX, height=ROW_HEIGHT_PX, anchor="w").grid(
            row=row, column=0, sticky="w", padx=PAD_PX
        )
        variable = tk.StringVar(self)
        if spec.kind == FieldKind.CHOICE:
            widget: Any = ctk.CTkOptionMenu(self, values=list(spec.options), variable=variable, width=FIELD_WIDTH_PX, height=ROW_HEIGHT_PX)
        else:
            mask = SECRET_MASK_CHAR if spec.kind == FieldKind.SECRET else ""
            widget = ctk.CTkEntry(self, textvariable=variable, width=FIELD_WIDTH_PX, height=ROW_HEIGHT_PX, show=mask)
        widget.grid(row=row, column=1, sticky="ew", padx=PAD_PX, pady=FIELD_PAD_Y_PX)
        self._variables[spec] = variable

    def _add_number_block(self, row: int) -> None:
        box = ctk.CTkFrame(self, fg_color="transparent")
        box.grid(row=row, column=0, columnspan=2, sticky="ew", padx=PAD_PX)
        numbers = [spec for spec in SETTINGS_FIELDS if spec.kind in (FieldKind.FLOAT, FieldKind.INT)]
        for index, spec in enumerate(numbers):
            grid_row, pair = divmod(index, NUMBER_PAIR_COLUMNS)
            ctk.CTkLabel(box, text=spec.label, width=NUMBER_LABEL_WIDTH_PX, height=ROW_HEIGHT_PX, anchor="w").grid(
                row=grid_row, column=pair * 2, sticky="w", padx=(0 if pair == 0 else PAD_PX, 0)
            )
            variable = tk.StringVar(self)
            ctk.CTkEntry(box, textvariable=variable, width=NUMBER_FIELD_WIDTH_PX, height=ROW_HEIGHT_PX).grid(
                row=grid_row, column=pair * 2 + 1, sticky="w", padx=(PAD_PX // 2, 0), pady=FIELD_PAD_Y_PX
            )
            self._variables[spec] = variable

    def _add_switches(self, row: int) -> None:
        box = ctk.CTkFrame(self, fg_color="transparent")
        box.grid(row=row, column=0, columnspan=2, sticky="ew", padx=PAD_PX, pady=(PAD_PX, 0))
        switches = [spec for spec in SETTINGS_FIELDS if spec.kind == FieldKind.BOOL]
        for index, spec in enumerate(switches):
            variable = tk.BooleanVar(self)
            grid_row, grid_column = divmod(index, SWITCH_COLUMNS)
            ctk.CTkSwitch(box, text=spec.label, variable=variable, height=ROW_HEIGHT_PX - 4).grid(
                row=grid_row, column=grid_column, sticky="w", pady=FIELD_PAD_Y_PX
            )
            self._variables[spec] = variable

    def _build_roi_row(self, row: int, on_pick_roi: Callable[[], None], on_clear_roi: Callable[[], None]) -> None:
        """Label, current ROI and both buttons on one line."""
        box = ctk.CTkFrame(self, fg_color="transparent")
        box.grid(row=row, column=0, columnspan=2, sticky="ew", padx=PAD_PX, pady=PAD_PX)
        box.grid_columnconfigure(1, weight=1)
        ctk.CTkLabel(box, text=strings.LABEL_ROI, anchor="w", height=ROW_HEIGHT_PX).grid(row=0, column=0, sticky="w", padx=(0, PAD_PX))
        self._roi_label = ctk.CTkLabel(box, text=strings.ROI_NOT_SET, anchor="w", height=ROW_HEIGHT_PX)
        self._roi_label.grid(row=0, column=1, sticky="w")
        ctk.CTkButton(box, text=strings.BUTTON_PICK_ROI, command=on_pick_roi, width=SMALL_BUTTON_WIDTH_PX, height=ROW_HEIGHT_PX).grid(
            row=0, column=2, padx=(PAD_PX, 0)
        )
        ctk.CTkButton(
            box, text=strings.BUTTON_CLEAR_ROI, command=on_clear_roi, width=SMALL_BUTTON_WIDTH_PX, height=ROW_HEIGHT_PX, fg_color="gray30"
        ).grid(row=0, column=3, padx=(PAD_PX, 0))

    def load(self, config: AppConfig) -> None:
        for spec, variable in self._variables.items():
            value = getattr(getattr(config, spec.section), spec.key)
            variable.set(value if spec.kind == FieldKind.BOOL else str(value))
        self.show_roi(Box.from_list(config.desktop.roi))
        self.show_providers(config.providers)

    def show_providers(self, providers: list[ProviderConfig]) -> None:
        self._provider_label.configure(text=describe_providers(providers))

    def show_roi(self, roi: Box | None) -> None:
        self._roi_label.configure(text=str(roi.to_list()) if roi else strings.ROI_NOT_SET)

    def apply_to(self, config: AppConfig) -> AppConfig:
        """Return a copy of config updated from the widgets; raises SettingInvalidError."""
        updated = AppConfig.from_dict(config.to_dict())
        for spec, variable in self._variables.items():
            raw_value = variable.get()
            if spec.kind == FieldKind.BOOL:
                setattr(getattr(updated, spec.section), spec.key, bool(raw_value))
                continue
            try:
                parsed = PARSERS[spec.kind](str(raw_value))
            except ValueError as error:
                raise SettingInvalidError(spec, str(raw_value)) from error
            setattr(getattr(updated, spec.section), spec.key, parsed)
        return updated


class StatsPanel(ctk.CTkFrame):
    COLUMNS = (strings.STATS_HEADER_TYPE, strings.STATS_HEADER_SOLVED, strings.STATS_HEADER_FAILED, strings.STATS_HEADER_ATTEMPTS)

    def __init__(self, master: Any) -> None:
        super().__init__(master)
        section_title(self, strings.SECTION_STATS).grid(row=0, column=0, columnspan=len(self.COLUMNS), sticky="w", padx=PAD_PX)
        for column, header in enumerate(self.COLUMNS):
            ctk.CTkLabel(self, text=header, anchor="w").grid(row=1, column=column, sticky="w", padx=PAD_PX)
        self._cells: dict[CaptchaType, list[ctk.CTkLabel]] = {}
        for row, captcha_type in enumerate(SOLVABLE_CAPTCHA_TYPES, start=2):
            ctk.CTkLabel(self, text=captcha_type.label, anchor="w").grid(row=row, column=0, sticky="w", padx=PAD_PX)
            cells = [ctk.CTkLabel(self, text="0") for _ in self.COLUMNS[1:]]
            for column, cell in enumerate(cells, start=1):
                cell.grid(row=row, column=column, padx=PAD_PX)
            self._cells[captcha_type] = cells

    def update_stats(self, stats: dict[CaptchaType, Any]) -> None:
        for captcha_type, cells in self._cells.items():
            entry = stats.get(captcha_type)
            if entry is None:
                continue
            for cell, value in zip(cells, (entry.solved, entry.failed, entry.attempts)):
                cell.configure(text=str(value))


class LogPanel(ctk.CTkFrame):
    def __init__(self, master: Any, on_line: Callable[[str], None] | None = None) -> None:
        super().__init__(master)
        self._on_line = on_line  # mirrors every line elsewhere (the status line that stays visible when compact)
        self.grid_columnconfigure(0, weight=1)
        self.grid_rowconfigure(1, weight=1)
        section_title(self, strings.SECTION_LOG).grid(row=0, column=0, sticky="w", padx=PAD_PX, pady=(PAD_PX // 2, 0))
        self._textbox = ctk.CTkTextbox(self, font=LOG_FONT, wrap="word", state="disabled")
        self._textbox.grid(row=1, column=0, sticky="nsew", padx=PAD_PX, pady=(PAD_PX // 2, PAD_PX // 2))
        self._preview = ctk.CTkLabel(self, text=strings.PREVIEW_EMPTY, height=24)
        self._preview.grid(row=2, column=0, sticky="ew", padx=PAD_PX, pady=(0, PAD_PX // 2))
        self._preview_image: ctk.CTkImage | None = None  # keep a reference or Tk drops it

    def append(self, line: str) -> None:
        self._textbox.configure(state="normal")
        self._textbox.insert(LOG_END, f"{line}\n")
        line_count = int(self._textbox.index("end-1c").split(".")[0])
        if line_count > MAX_LOG_LINES:
            self._textbox.delete("1.0", f"{line_count - MAX_LOG_LINES}.0")
        self._textbox.see(LOG_END)
        self._textbox.configure(state="disabled")
        if self._on_line is not None:
            self._on_line(line)

    def show_preview(self, image_bgr: np.ndarray) -> None:
        height, width = image_bgr.shape[:2]
        scale = min(PREVIEW_MAX_WIDTH_PX / width, PREVIEW_MAX_HEIGHT_PX / height, 1.0)
        pil_image = Image.fromarray(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB))
        self._preview_image = ctk.CTkImage(light_image=pil_image, dark_image=pil_image, size=(int(width * scale), int(height * scale)))
        self._preview.configure(image=self._preview_image, text="")
