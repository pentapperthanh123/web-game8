"""Solver registry: one solver per captcha type, all sharing one pooled API."""

from __future__ import annotations

from typing import Callable

from core.cancellation import StopCheck, never_stop
from core.config import AppConfig
from core.types import CaptchaType
from solvers.api_client import CaptchaApiProvider
from solvers.base import CaptchaSolver
from solvers.captcha_solver import solve_captcha
from solvers.icon_click_solver import IconClickSolver
from solvers.object3d_solver import Object3DSolver
from solvers.provider_router import create_captcha_api
from solvers.rotate_solver import RotateSolver
from solvers.slide_opencv import SlideSolver

SOLVER_CLASSES: tuple[type[CaptchaSolver], ...] = (SlideSolver, RotateSolver, Object3DSolver, IconClickSolver)


def create_solver_registry(
    config: AppConfig,
    api: CaptchaApiProvider | None = None,
    notify: Callable[[str], None] | None = None,
    should_stop: StopCheck = never_stop,
) -> dict[CaptchaType, CaptchaSolver]:
    """`notify` receives provider-pool messages (key cooled down, provider switched);
    `should_stop` lets the pool give up between keys once the user presses Stop."""
    provider = api if api is not None else create_captcha_api(config, notify, should_stop)
    return {solver_cls.captcha_type: solver_cls(config.solver, provider) for solver_cls in SOLVER_CLASSES}


__all__ = ["CaptchaSolver", "SOLVER_CLASSES", "create_solver_registry", "solve_captcha"]
