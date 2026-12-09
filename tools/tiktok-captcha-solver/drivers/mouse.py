"""Simple mouse helpers targeting the TikTok LIVE Studio window (coordinates relative to the window)."""

from __future__ import annotations

import pyautogui
import pygetwindow as gw

from core.constants import LIVE_STUDIO_WINDOW_TITLE


def _find_live_window() -> gw.Win32Window | None:
    windows = gw.getWindowsWithTitle(LIVE_STUDIO_WINDOW_TITLE)
    return windows[0] if windows else None


def _to_screen(x: int, y: int) -> tuple[int, int] | None:
    window = _find_live_window()
    if window is None:
        return None
    return window.left + x, window.top + y


def move_mouse(x: int, y: int) -> bool:
    point = _to_screen(x, y)
    if point is None:
        return False
    pyautogui.moveTo(*point)
    return True


def click(x: int, y: int) -> bool:
    point = _to_screen(x, y)
    if point is None:
        return False
    pyautogui.click(*point)
    return True
