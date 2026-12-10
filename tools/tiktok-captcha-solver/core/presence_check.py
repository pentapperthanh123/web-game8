"""Spot TikTok LIVE Studio's "detected inactivity" verification so a human can answer it in time.

The dialog ("LIVE will end in 04:59 ... Complete the verification to continue your current LIVE") is a DARK
panel over the stream preview, with a picture and a slider under it. It checks that the streamer is present,
so this module only finds it and raises an alarm: it never moves the mouse.

Heuristic, no templates: dark dialog-sized panels whose inside has the picture + slider layout of a captcha
(core.detector.analyze_layout works on any background colour, it measures against the panel's own border).
"""

from __future__ import annotations

import logging
import threading

import cv2
import numpy as np
import requests

from core.config import AlertConfig
from core.detector import analyze_layout
from core.types import Box

LOGGER = logging.getLogger(__name__)

DARK_PANEL_GRAY_RANGE = (16, 100)
# The app around the dialog is dark too, so one dark mask glues them together. Instead every common flat grey
# level is masked on its own (app background, dialog, cards each get their own level) and searched for panels.
FLAT_LEVEL_TOLERANCE = 5
MAX_FLAT_LEVELS = 14
LEVEL_PEAK_SPACING = FLAT_LEVEL_TOLERANCE + 1
DARK_PANEL_CLOSE_KERNEL_PX = 7
MIN_PANEL_WIDTH_PX = 200
PANEL_SCREEN_FRACTION_RANGE = (0.005, 0.6)
PANEL_ASPECT_RANGE = (0.42, 1.35)  # width / height: the dialog is a little taller than wide
PANEL_DARK_FILL_MIN = 0.32  # share of the panel's box in its flat grey (the picture and slider are not)
MODAL_SIGNATURE_GRAYS = (38, 43)  # #262626 and #2B2B2B TikTok LIVE Studio modal backgrounds

WEBHOOK_TIMEOUT_S = 8.0
WEBHOOK_KIND_NTFY = "ntfy"
WEBHOOK_KIND_DISCORD = "discord"
BEEP_FREQUENCY_HZ = 1800
BEEP_DURATION_MS = 350


def flat_dark_levels(gray: np.ndarray, min_pixels: int) -> list[int]:
    """The most common dark grey levels, at least LEVEL_PEAK_SPACING apart, each covering min_pixels or more."""
    low, high = DARK_PANEL_GRAY_RANGE
    counts = np.bincount(gray.ravel(), minlength=256)[low : high + 1]
    window = np.convolve(counts, np.ones(LEVEL_PEAK_SPACING, np.int64), mode="same")
    levels: list[int] = []
    for index in np.argsort(window)[::-1]:
        if window[index] < min_pixels or len(levels) >= MAX_FLAT_LEVELS:
            break
        level = int(index) + low
        if all(abs(level - taken) >= LEVEL_PEAK_SPACING for taken in levels):
            levels.append(level)
    return levels


def find_dark_panels(screen_bgr: np.ndarray) -> list[Box]:
    """Flat dark dialog-sized panels, largest first."""
    gray = cv2.cvtColor(screen_bgr, cv2.COLOR_BGR2GRAY)
    screen_area = gray.shape[0] * gray.shape[1]
    min_area = screen_area * PANEL_SCREEN_FRACTION_RANGE[0]
    kernel = np.ones((DARK_PANEL_CLOSE_KERNEL_PX, DARK_PANEL_CLOSE_KERNEL_PX), np.uint8)
    panels: list[Box] = []
    levels = flat_dark_levels(gray, int(min_area * PANEL_DARK_FILL_MIN))
    for sig in MODAL_SIGNATURE_GRAYS:
        if all(abs(sig - lvl) >= LEVEL_PEAK_SPACING for lvl in levels):
            levels.append(sig)
    for level in levels:
        mask = cv2.inRange(gray, level - FLAT_LEVEL_TOLERANCE, level + FLAT_LEVEL_TOLERANCE)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for contour in contours:
            box = Box(*cv2.boundingRect(contour))
            if box.w < MIN_PANEL_WIDTH_PX or not PANEL_ASPECT_RANGE[0] <= box.aspect <= PANEL_ASPECT_RANGE[1]:
                continue
            if not PANEL_SCREEN_FRACTION_RANGE[0] <= box.area / screen_area <= PANEL_SCREEN_FRACTION_RANGE[1]:
                continue
            if cv2.countNonZero(box.crop(mask)) / box.area >= PANEL_DARK_FILL_MIN:
                panels.append(box)
    return sorted(panels, key=lambda panel: panel.area, reverse=True)


def find_presence_check(screen_bgr: np.ndarray) -> Box | None:
    """The dark verification dialog (picture + slider or Confirm button inside a dark panel), or None.

    Smallest first: the page around the dialog (its drop shadow, a dark backdrop) can form a bigger flat panel
    holding the whole dialog, where the slider then touches the panel edge and passes for a Confirm button.
    """
    for panel in reversed(find_dark_panels(screen_bgr)):
        if analyze_layout(panel.crop(screen_bgr)).is_complete:
            return panel
    return None


def beep(count: int) -> None:
    try:
        import winsound
    except ImportError:
        return
    for _ in range(max(0, count)):
        winsound.Beep(BEEP_FREQUENCY_HZ, BEEP_DURATION_MS)


def send_webhook(config: AlertConfig, message: str) -> None:
    """Fire-and-forget phone notification (ntfy topic URL or Discord webhook). Errors are only logged."""
    url = config.webhook_url.strip()
    if not url:
        return

    def post() -> None:
        try:
            if config.webhook_kind == WEBHOOK_KIND_DISCORD:
                requests.post(url, json={"content": message}, timeout=WEBHOOK_TIMEOUT_S)
            else:
                headers = {"Priority": "urgent", "Tags": "rotating_light"} if config.webhook_kind == WEBHOOK_KIND_NTFY else {}
                requests.post(url, data=message.encode("utf-8"), headers=headers, timeout=WEBHOOK_TIMEOUT_S)
        except requests.RequestException as error:
            LOGGER.warning("Không gửi được báo động: %s", error)

    threading.Thread(target=post, daemon=True).start()
