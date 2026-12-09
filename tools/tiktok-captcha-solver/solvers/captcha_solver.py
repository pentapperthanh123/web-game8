"""Manual helper: snapshot the TikTok LIVE Studio window and return its title."""

from __future__ import annotations

import time

import cv2
import numpy as np
import pyautogui
import pygetwindow as gw

from core.constants import LIVE_STUDIO_WINDOW_TITLE, WINDOW_READY_DELAY_S

CAPTURE_OUTPUT_PATH = "live_window_capture.png"


def solve_captcha() -> str | None:
    windows = gw.getWindowsWithTitle(LIVE_STUDIO_WINDOW_TITLE)
    if not windows:
        print(f"{LIVE_STUDIO_WINDOW_TITLE} window not found.")
        return None
    window = windows[0]
    time.sleep(WINDOW_READY_DELAY_S)
    screenshot = pyautogui.screenshot(region=(window.left, window.top, window.width, window.height))
    frame_bgr = cv2.cvtColor(np.array(screenshot), cv2.COLOR_RGB2BGR)
    cv2.imwrite(CAPTURE_OUTPUT_PATH, frame_bgr)
    return window.title


if __name__ == "__main__":
    solve_captcha()
