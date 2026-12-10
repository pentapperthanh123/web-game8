"""Driver interface: where pixels come from and where the mouse goes."""

from __future__ import annotations

from abc import ABC, abstractmethod

import numpy as np

from core.human_mouse import MouseBackend
from core.types import CaptchaSnapshot


class DriverError(Exception):
    """The target app/browser is unreachable."""


class CaptchaDriver(ABC):
    name: str = ""

    @abstractmethod
    def connect(self) -> None:
        """Open capture/browser handles. Called from the worker thread."""

    @abstractmethod
    def close(self) -> None:
        """Release handles. Must be safe to call more than once."""

    @abstractmethod
    def find_captcha(self) -> CaptchaSnapshot | None:
        """Capture once and return the captcha if one is on screen."""

    @abstractmethod
    def mouse_backend(self) -> MouseBackend:
        """Backend that moves the pointer in this driver's coordinate space."""

    def capture_screen(self) -> np.ndarray | None:
        """The whole watched area (window, ROI or screen) as BGR, for the presence-check watcher; None if unsupported."""
        return None

    @property
    def last_capture_origin(self) -> tuple[float, float]:
        """Top-left screen coordinates of the last capture_screen() frame."""
        return (0.0, 0.0)

    def prepare_for_action(self) -> None:
        """Hook to focus the target before mouse actions."""
