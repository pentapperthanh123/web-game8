"""Manual helper: capture the TikTok LIVE Studio window and preview the crop."""

from __future__ import annotations

import time

import cv2
import numpy as np
import pyautogui
import pygetwindow as gw
from PIL import Image

from core.constants import LIVE_STUDIO_WINDOW_TITLE, WINDOW_READY_DELAY_S

PREVIEW_SIZE = (800, 600)
CROP_OUTPUT_PATH = "live_crop.png"
PREVIEW_WINDOW_NAME = "cropped_image"


def capture_window(window: gw.Win32Window, size: tuple[int, int] = PREVIEW_SIZE) -> Image.Image:
    screenshot = pyautogui.screenshot(region=(window.left, window.top, window.width, window.height))
    return screenshot.resize(size)


def crop_image(screenshot: Image.Image, region: tuple[int, int, int, int]) -> Image.Image:
    return screenshot.crop(region)


def solve_captcha() -> Image.Image | None:
    windows = gw.getWindowsWithTitle(LIVE_STUDIO_WINDOW_TITLE)
    if not windows:
        print(f"{LIVE_STUDIO_WINDOW_TITLE} window not found.")
        return None
    time.sleep(WINDOW_READY_DELAY_S)
    screenshot = capture_window(windows[0])
    cropped = crop_image(screenshot, region=(0, 0, *PREVIEW_SIZE))
    cropped.save(CROP_OUTPUT_PATH)
    cv2.imshow(PREVIEW_WINDOW_NAME, cv2.cvtColor(np.array(cropped), cv2.COLOR_RGB2BGR))
    cv2.waitKey(0)
    cv2.destroyAllWindows()
    return cropped


if __name__ == "__main__":
    solve_captcha()
