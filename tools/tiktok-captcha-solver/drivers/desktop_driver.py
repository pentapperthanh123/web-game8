"""TikTok LIVE Studio (Windows desktop): mss screen capture + pygetwindow + pyautogui.

All coordinates are physical screen pixels: the process is made DPI-aware in
main.py, so mss, pygetwindow and pyautogui agree on one coordinate space.
"""

from __future__ import annotations

import ctypes
import ctypes.wintypes
import logging
import sys
from typing import Any

import cv2
import numpy as np

from core.config import DesktopConfig
from core.constants import MonitorScope
from core.detector import CaptchaDetector, analyze_layout
from core.human_mouse import MouseBackend
from core.imaging import open_screen_grabber
from core.presence_check import find_presence_check
from core.types import Box, CaptchaSnapshot, Point
from drivers.base import CaptchaDriver, DriverError

LOGGER = logging.getLogger(__name__)
ALL_MONITORS_INDEX = 0
MIN_WINDOW_SIDE_PX = 200
GA_ROOT = 2
PER_MONITOR_DPI_AWARE = 2


def ensure_dpi_awareness() -> None:
    """Keep GetWindowRect, mss and pyautogui in physical screen pixels on scaled displays."""
    if sys.platform != "win32":
        return
    windll = getattr(ctypes, "windll", None)
    if windll is None:
        return
    try:
        windll.shcore.SetProcessDpiAwareness(PER_MONITOR_DPI_AWARE)
    except (AttributeError, OSError):
        try:
            windll.user32.SetProcessDPIAware()
        except OSError:
            pass


def _get_physical_window_box(window: Any) -> Box:
    """Return physical (win_x, win_y, win_w, win_h) via Win32 GetWindowRect when available."""
    hwnd = getattr(window, "_hWnd", None)
    if hwnd and sys.platform == "win32":
        windll = getattr(ctypes, "windll", None)
        if windll is not None:
            rect = ctypes.wintypes.RECT()
            if windll.user32.GetWindowRect(hwnd, ctypes.byref(rect)):
                w = rect.right - rect.left
                h = rect.bottom - rect.top
                if w >= MIN_WINDOW_SIDE_PX and h >= MIN_WINDOW_SIDE_PX:
                    return Box(int(rect.left), int(rect.top), int(w), int(h))
    return Box(int(window.left), int(window.top), int(window.width), int(window.height))


def _is_point_in_target_window(screen_x: int, screen_y: int, target_hwnd: int | None) -> bool:
    """True when the top-most window at (screen_x, screen_y) is target_hwnd (not Telegram/VS Code on top)."""
    if target_hwnd is None or sys.platform != "win32":
        return True
    windll = getattr(ctypes, "windll", None)
    if windll is None:
        return True
    point = ctypes.wintypes.POINT(screen_x, screen_y)
    hwnd = windll.user32.WindowFromPoint(point)
    if not hwnd:
        return False
    root_hwnd = windll.user32.GetAncestor(hwnd, GA_ROOT) or hwnd
    return int(root_hwnd) == int(target_hwnd)


class PyAutoGuiMouse(MouseBackend):
    def __init__(self) -> None:
        import pyautogui

        pyautogui.PAUSE = 0
        pyautogui.MINIMUM_DURATION = 0
        pyautogui.FAILSAFE = True  # slam the mouse into a screen corner to abort
        self._gui = pyautogui

    def position(self) -> Point:
        x, y = self._gui.position()
        return (float(x), float(y))

    def move_to(self, x: float, y: float) -> None:
        self._gui.moveTo(round(x), round(y), _pause=False)

    def press(self) -> None:
        self._gui.mouseDown(_pause=False)

    def release(self) -> None:
        self._gui.mouseUp(_pause=False)


def find_target_window(keyword: str) -> Any | None:
    """Largest visible, non-minimized window whose title contains keyword (case-insensitive)."""
    import pygetwindow

    needle = keyword.lower().strip()
    if not needle:
        return None
    matches = [
        window
        for window in pygetwindow.getAllWindows()
        if needle in window.title.lower()
        and not window.isMinimized
        and window.width >= MIN_WINDOW_SIDE_PX
        and window.height >= MIN_WINDOW_SIDE_PX
    ]
    if not matches:
        return None
    return max(matches, key=lambda window: window.width * window.height)


class DesktopDriver(CaptchaDriver):
    name = "desktop"

    def __init__(self, config: DesktopConfig) -> None:
        self._config = config
        self._detector = CaptchaDetector()
        self._screen_grabber: Any = None
        self._mouse: PyAutoGuiMouse | None = None
        self._window: Any = None
        self._last_capture_origin: Point = (0.0, 0.0)

    def connect(self) -> None:
        ensure_dpi_awareness()
        self._screen_grabber = open_screen_grabber()
        self._mouse = PyAutoGuiMouse()

    def close(self) -> None:
        if self._screen_grabber is not None:
            self._screen_grabber.close()
            self._screen_grabber = None

    def mouse_backend(self) -> MouseBackend:
        if self._mouse is None:
            raise DriverError("Desktop driver chưa connect()")
        return self._mouse

    def _resolve_full_screen_monitor(self) -> dict[str, int]:
        monitors = self._screen_grabber.monitors
        scope = self._config.capture_monitor
        if scope == MonitorScope.ALL.value or len(monitors) <= 2:
            return monitors[ALL_MONITORS_INDEX] if scope == MonitorScope.ALL.value else monitors[-1]
        if scope == MonitorScope.CURRENT.value and sys.platform == "win32":
            windll = getattr(ctypes, "windll", None)
            if windll is not None:
                pt = ctypes.wintypes.POINT()
                if windll.user32.GetCursorPos(ctypes.byref(pt)):
                    for mon in monitors[1:]:
                        if mon["left"] <= pt.x < mon["left"] + mon["width"] and mon["top"] <= pt.y < mon["top"] + mon["height"]:
                            return mon
        for mon in monitors[1:]:
            if mon["left"] == 0 and mon["top"] == 0:
                return mon
        return monitors[1]

    def _capture_region(self) -> tuple[Box, bool] | None:
        """Return (region, use_whole_capture). The ROI, if set, is trusted as the dialog area."""
        roi = Box.from_list(self._config.roi)
        if roi is not None:
            return roi, True
        self._window = find_target_window(self._config.window_title_keyword)
        if self._window is not None:
            return _get_physical_window_box(self._window), False
        if not self._config.fallback_full_screen:
            return None
        monitor = self._resolve_full_screen_monitor()
        return Box(monitor["left"], monitor["top"], monitor["width"], monitor["height"]), False

    def _grab(self, region: Box) -> np.ndarray:
        if self._screen_grabber is None:
            raise DriverError("Desktop driver chưa connect()")
        shot = self._screen_grabber.grab({"left": region.x, "top": region.y, "width": region.w, "height": region.h})
        return cv2.cvtColor(np.asarray(shot), cv2.COLOR_BGRA2BGR)

    @property
    def last_capture_origin(self) -> Point:
        return self._last_capture_origin

    def capture_screen(self) -> np.ndarray | None:
        capture = self._capture_region()
        if capture is None:
            return None
        region = capture[0]
        self._last_capture_origin = (float(region.x), float(region.y))
        return self._grab(region)

    def find_captcha(self) -> CaptchaSnapshot | None:
        capture = self._capture_region()
        if capture is None:
            return None
        region, use_whole_capture = capture
        screen = self._grab(region)
        detected = self._detector.detect(screen, use_whole_capture=use_whole_capture)
        if detected is None:
            dark_panel = find_presence_check(screen)
            if dark_panel is not None:
                dark_layout = analyze_layout(dark_panel.crop(screen))
                if dark_layout.is_complete:
                    detected = (dark_panel, dark_layout)
        if detected is None:
            return None
        dialog, layout = detected
        if not use_whole_capture and self._window is not None:
            target_hwnd = getattr(self._window, "_hWnd", None)
            center_x = region.x + dialog.x + dialog.w // 2
            center_y = region.y + dialog.y + dialog.h // 2
            if not _is_point_in_target_window(center_x, center_y, target_hwnd):
                return None
        return CaptchaSnapshot(
            frame=dialog.crop(screen).copy(),
            origin=(float(region.x + dialog.x), float(region.y + dialog.y)),
            layout=layout,
            window_origin=(float(region.x), float(region.y)),
            modal_box=dialog,
        )

    def prepare_for_action(self) -> None:
        if not self._config.activate_window or self._window is None:
            return
        try:
            self._window.activate()
        except Exception as error:  # pygetwindow raises bare Exception subclasses from win32
            LOGGER.warning("Không focus được cửa sổ: %s", error)
