"""App-wide constants: paths, enums and names shared by every module."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from pathlib import Path

APP_NAME = "TikTok Captcha Solver"
APP_ROOT = Path(__file__).resolve().parent.parent
CONFIG_EXAMPLE_PATH = APP_ROOT / "config.example.json"
CONFIG_LOCAL_PATH = APP_ROOT / "config.local.json"
DEBUG_DIR = APP_ROOT / "debug"
CHROME_PROFILE_DIR = APP_ROOT / ".chrome-profile"
LIVE_STUDIO_WINDOW_TITLE = "TikTok LIVE Studio"
WINDOW_READY_DELAY_S = 1.0

API_KEY_ENV_VAR = "CAPTCHA_API_KEY"
CONFIG_ENCODING = "utf-8"
FORCE_TYPE_AUTO = "auto"


class RunMode(str, Enum):
    """Where the captcha is rendered."""

    DESKTOP = "desktop"
    WEB = "web"


class MonitorScope(str, Enum):
    """Which monitor(s) desktop mode captures when scanning full screen."""

    ALL = "all"
    CURRENT = "current"
    PRIMARY = "primary"


class ApiProviderName(str, Enum):
    """Legacy single-provider setting (config.api.provider); migrated into ProviderType."""

    NONE = "none"
    SADCAPTCHA = "sadcaptcha"
    TWOCAPTCHA = "2captcha"


class ProviderType(str, Enum):
    """Backends a provider-pool entry can use."""

    GEMINI = "gemini"
    OPENROUTER = "openrouter"
    OPENAI_COMPATIBLE = "openai_compatible"
    SADCAPTCHA = "sadcaptcha"
    CAPSOLVER = "capsolver"
    TWOCAPTCHA = "2captcha"


LLM_PROVIDER_TYPES = frozenset({ProviderType.GEMINI, ProviderType.OPENROUTER, ProviderType.OPENAI_COMPATIBLE})


@dataclass(frozen=True)
class ProviderPreset:
    label: str
    base_url: str
    model: str


PROVIDER_PRESETS: dict[ProviderType, ProviderPreset] = {
    ProviderType.GEMINI: ProviderPreset(
        "Google Gemini Vision", "https://generativelanguage.googleapis.com/v1beta", "gemini-3.1-flash-lite"
    ),
    ProviderType.OPENROUTER: ProviderPreset(
        "OpenRouter Vision", "https://openrouter.ai/api/v1", "nvidia/nemotron-3.5-super-vl:free"
    ),
    ProviderType.OPENAI_COMPATIBLE: ProviderPreset(
        "Qwen VL (DashScope)", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "qwen-vl-max"
    ),
    ProviderType.SADCAPTCHA: ProviderPreset("SadCaptcha", "https://www.sadcaptcha.com/api/v1", ""),
    ProviderType.CAPSOLVER: ProviderPreset("CapSolver", "https://api.capsolver.com", ""),
    ProviderType.TWOCAPTCHA: ProviderPreset("2Captcha", "https://api.2captcha.com", ""),
}
