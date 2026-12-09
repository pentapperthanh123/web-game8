"""Click-through, non-activating green border highlight around the locked captcha region."""

from __future__ import annotations

import ctypes
import sys
import tkinter as tk
from typing import Any

BORDER_THICKNESS_PX = 3
BORDER_GAP_PX = 4
HIGHLIGHT_COLOR = "#2ECC71"

GWL_EXSTYLE = -20
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_NOACTIVATE = 0x08000000


def _make_click_through(window: tk.Toplevel) -> None:
    if sys.platform != "win32":
        return
    windll = getattr(ctypes, "windll", None)
    if windll is None:
        return
    try:
        hwnd = windll.user32.GetParent(window.winfo_id()) or window.winfo_id()
        style = windll.user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        windll.user32.SetWindowLongW(hwnd, GWL_EXSTYLE, style | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)
    except OSError:
        pass


class HighlightOverlay:
    """Four thin border bars outside the locked box so clicks, drags and screenshots stay untouched."""

    def __init__(self, master: Any) -> None:
        self._master = master
        self._bars: list[tk.Toplevel] = []

    def show(self, box: tuple[int, int, int, int]) -> None:
        x, y, w, h = box
        t = BORDER_THICKNESS_PX
        g = BORDER_GAP_PX
        rects = (
            (x - g - t, y - g - t, w + 2 * (g + t), t),  # top
            (x - g - t, y + h + g, w + 2 * (g + t), t),  # bottom
            (x - g - t, y - g, t, h + 2 * g),  # left
            (x + w + g, y - g, t, h + 2 * g),  # right
        )
        self._ensure_bars()
        for bar, (bx, by, bw, bh) in zip(self._bars, rects):
            bar.geometry(f"{max(1, bw)}x{max(1, bh)}+{bx}+{by}")
            bar.deiconify()
            bar.lift()

    def hide(self) -> None:
        for bar in self._bars:
            try:
                bar.withdraw()
            except tk.TclError:
                pass

    def destroy(self) -> None:
        for bar in self._bars:
            try:
                bar.destroy()
            except tk.TclError:
                pass
        self._bars.clear()

    def _ensure_bars(self) -> None:
        if self._bars and all(bar.winfo_exists() for bar in self._bars):
            return
        self.destroy()
        for _ in range(4):
            bar = tk.Toplevel(self._master)
            bar.overrideredirect(True)
            bar.attributes("-topmost", True)
            bar.configure(background=HIGHLIGHT_COLOR)
            bar.update_idletasks()
            _make_click_through(bar)
            self._bars.append(bar)
