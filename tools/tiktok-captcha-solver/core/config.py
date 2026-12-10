"""Typed app configuration: defaults <- config.example.json <- config.local.json."""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field, fields
from pathlib import Path
from typing import Any, TypeVar

from core.constants import (
    API_KEY_ENV_VAR,
    CONFIG_ENCODING,
    CONFIG_EXAMPLE_PATH,
    CONFIG_LOCAL_PATH,
    FORCE_TYPE_AUTO,
    PROVIDER_PRESETS,
    ApiProviderName,
    MonitorScope,
    ProviderType,
    RunMode,
)

JSON_INDENT = 2
DEFAULT_PROVIDER_PRIORITY = 1
PROVIDERS_KEY = "providers"


@dataclass
class GeneralConfig:
    mode: str = RunMode.DESKTOP.value
    scan_interval_s: float = 1.5
    verify_delay_s: float = 2.0
    # The captcha must still be gone this long after the first check: TikTok blanks it while it reloads a new
    # picture after a wrong answer, and one empty scan then looked like a success.
    verify_confirm_s: float = 1.2
    max_retries: int = 3
    cooldown_after_fail_s: float = 20.0
    force_type: str = FORCE_TYPE_AUTO
    save_debug: bool = True
    dry_run: bool = False
    sound_alert: bool = True
    autostart: bool = False  # start the captcha loop as soon as the window opens
    # Watch and alarm only, never touch the mouse: LIVE Studio's "detected inactivity" check is TikTok making
    # sure a person is present, so a person must answer it.
    alert_only: bool = True
    # Never touch the mouse unless the captcha's prompt was read (DOM text on web, OCR on desktop). Without it a
    # bright panel with a picture and a bar under it (e.g. the game preview in LIVE Studio) passed for a captcha.
    require_prompt_text: bool = True
    # Pause auto-solving after this many failed captcha episodes (ones where the mouse was moved) inside
    # failure_window_s: every wrong answer counts against the account at TikTok, so a human takes over. The app
    # keeps running, watching and alarming, and solves again once old failures age out of the window.
    max_failed_episodes: int = 1
    failure_window_s: float = 3600.0


@dataclass
class TikTokConfig:
    server_url: str = "http://127.0.0.1:4000"  # monorepo Node server (pnpm dev:server)
    username: str = ""
    auto_connect_on_launch: bool = False
    status_poll_s: float = 3.0


@dataclass
class ApiConfig:
    provider: str = ApiProviderName.NONE.value  # legacy, migrated into AppConfig.providers
    api_key: str = ""  # legacy, migrated into AppConfig.providers
    timeout_s: float = 60.0
    poll_interval_s: float = 3.0

    def resolved_key(self) -> str:
        return self.api_key.strip() or os.environ.get(API_KEY_ENV_VAR, "").strip()


@dataclass
class ProviderConfig:
    """One provider-pool entry: a backend type plus any number of rotating API keys."""

    id: str = ""
    name: str = ""
    type: str = ProviderType.GEMINI.value
    base_url: str = ""
    model: str = ""
    api_keys: list[str] = field(default_factory=list)
    enabled: bool = True
    priority: int = DEFAULT_PROVIDER_PRIORITY

    @property
    def provider_type(self) -> ProviderType | None:
        try:
            return ProviderType(self.type)
        except ValueError:
            return None

    @property
    def is_usable(self) -> bool:
        return self.enabled and self.provider_type is not None and bool(self.api_keys)

    @property
    def display_name(self) -> str:
        return self.name or self.id or self.type


def normalize_api_keys(raw: Any) -> list[str]:
    """Accept a list or a newline-separated string; strip, drop blanks, keep first occurrence."""
    lines = raw.splitlines() if isinstance(raw, str) else list(raw or [])
    keys: list[str] = []
    for line in lines:
        key = str(line).strip()
        if key and key not in keys:
            keys.append(key)
    return keys


def preset_provider(provider_type: ProviderType, keys: list[str], provider_id: str = "") -> ProviderConfig:
    preset = PROVIDER_PRESETS[provider_type]
    return ProviderConfig(
        id=provider_id or provider_type.value,
        name=preset.label,
        type=provider_type.value,
        base_url=preset.base_url,
        model=preset.model,
        api_keys=keys,
    )


def _parse_providers(raw: Any) -> list[ProviderConfig]:
    if not isinstance(raw, list):
        return []
    providers: list[ProviderConfig] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        provider = _build_section(ProviderConfig, item)
        provider.api_keys = normalize_api_keys(provider.api_keys)
        providers.append(provider)
    assign_provider_ids(providers)
    return providers


def assign_provider_ids(providers: list[ProviderConfig]) -> None:
    """Give every provider a unique id (`{type}-{n}` when missing or duplicated)."""
    taken: set[str] = set()
    for provider in providers:
        candidate = provider.id.strip()
        suffix = 1
        while not candidate or candidate in taken:
            candidate = f"{provider.type}-{suffix}"
            suffix += 1
        provider.id = candidate
        taken.add(candidate)


def _migrate_legacy_api(api: ApiConfig, providers: list[ProviderConfig]) -> None:
    """Old configs had one `api.provider` + `api.api_key`: turn that into a pool entry once.

    Only a key written in the file is migrated; a key from the CAPTCHA_API_KEY env var is
    not copied to disk (it is still used at runtime, see AppConfig.usable_providers).
    """
    legacy_key = api.api_key.strip()
    try:
        legacy_type = ProviderType(api.provider)
    except ValueError:
        legacy_type = None
    if providers or legacy_type is None or not legacy_key:
        return
    providers.append(preset_provider(legacy_type, [legacy_key]))
    api.provider = ApiProviderName.NONE.value
    api.api_key = ""


def _legacy_env_provider(api: ApiConfig) -> list[ProviderConfig]:
    env_key = api.resolved_key()
    try:
        legacy_type = ProviderType(api.provider)
    except ValueError:
        return []
    return [preset_provider(legacy_type, [env_key])] if env_key else []


@dataclass
class AlertConfig:
    """How the streamer is told a verification is waiting (it ends the LIVE after a 5-minute countdown)."""

    webhook_url: str = ""  # e.g. https://ntfy.sh/<your-secret-topic> or a Discord webhook URL; empty = off
    webhook_kind: str = "ntfy"  # ntfy | discord | plain
    repeat_s: float = 30.0  # alarm again this often while the dialog stays on screen
    beep_count: int = 3
    telegram_bot_token: str = ""  # from @BotFather; empty = TELEGRAM_BOT_TOKEN env var, both empty = Telegram off
    telegram_chat_id: str = ""  # your chat / group id; empty = TELEGRAM_CHAT_ID env var
    telegram_send_photo: bool = True  # attach a snapshot of the dialog to the first alarm of each appearance
    telegram_notify_closed: bool = True  # also tell Telegram when the dialog is gone
    keyword_ocr_enabled: bool = True  # read on-screen text and match ALERT_KEYWORDS in alert-only mode
    keyword_scan_interval_s: float = 5.0  # how often to run full-screen OCR keyword check (5-8s recommended)
    keyword_cooldown_s: float = 60.0  # minimum seconds between alerts of the same AlertCategory


@dataclass
class DesktopConfig:
    window_title_keyword: str = "TikTok LIVE Studio"
    roi: list[int] | None = None  # [x, y, w, h] in absolute screen pixels
    fallback_full_screen: bool = False
    capture_monitor: str = MonitorScope.ALL.value
    activate_window: bool = False


@dataclass
class WebConfig:
    cdp_url: str = "http://127.0.0.1:9222"
    url_keyword: str = "tiktok"
    chrome_path: str = ""
    start_url: str = "https://www.tiktok.com/tiktokstudio"
    selectors: dict[str, list[str]] = field(default_factory=dict)  # overrides DEFAULT_SELECTORS


@dataclass
class SolverConfig:
    slide_ratio: float = 1.0
    slide_min_confidence: float = 0.5
    # A slide retry drags the same estimate again and misses by the same amount: retry 1 nudges this many px
    # left, retry 2 the same right, then 2x left, 2x right... (0 = always the same distance)
    slide_retry_nudge_px: float = 5.0
    rotate_local_enabled: bool = True
    rotate_local_min_confidence: float = 0.25
    rotate_local_trust_confidence: float = 0.6  # at/above this the local angle skips the API call
    rotate_relative_factor: float = 1.0
    rotate_inner_clockwise: bool = True


@dataclass
class MouseConfig:
    speed_factor: float = 1.0
    think_delay_s: list[float] = field(default_factory=lambda: [0.4, 1.1])
    overshoot_px: list[float] = field(default_factory=lambda: [2.0, 7.0])
    click_hold_s: list[float] = field(default_factory=lambda: [0.05, 0.14])
    between_clicks_s: list[float] = field(default_factory=lambda: [0.35, 0.9])


@dataclass
class AppConfig:
    general: GeneralConfig = field(default_factory=GeneralConfig)
    api: ApiConfig = field(default_factory=ApiConfig)
    desktop: DesktopConfig = field(default_factory=DesktopConfig)
    web: WebConfig = field(default_factory=WebConfig)
    solver: SolverConfig = field(default_factory=SolverConfig)
    mouse: MouseConfig = field(default_factory=MouseConfig)
    tiktok: TikTokConfig = field(default_factory=TikTokConfig)
    alert: AlertConfig = field(default_factory=AlertConfig)
    providers: list[ProviderConfig] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AppConfig":
        config = cls(
            general=_build_section(GeneralConfig, data.get("general")),
            api=_build_section(ApiConfig, data.get("api")),
            desktop=_build_section(DesktopConfig, data.get("desktop")),
            web=_build_section(WebConfig, data.get("web")),
            solver=_build_section(SolverConfig, data.get("solver")),
            mouse=_build_section(MouseConfig, data.get("mouse")),
            tiktok=_build_section(TikTokConfig, data.get("tiktok")),
            alert=_build_section(AlertConfig, data.get("alert")),
            providers=_parse_providers(data.get(PROVIDERS_KEY)),
        )
        _migrate_legacy_api(config.api, config.providers)
        return config

    @property
    def usable_providers(self) -> list[ProviderConfig]:
        usable = [provider for provider in self.providers if provider.is_usable]
        if usable:
            return usable
        return _legacy_env_provider(self.api)  # old setup: api.provider + CAPTCHA_API_KEY env var

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


SectionT = TypeVar("SectionT")


def _build_section(section_cls: type[SectionT], raw: Any) -> SectionT:
    if not isinstance(raw, dict):
        return section_cls()
    known_names = {item.name for item in fields(section_cls)}  # type: ignore[arg-type]
    return section_cls(**{key: value for key, value in raw.items() if key in known_names})


def _read_json(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with path.open("r", encoding=CONFIG_ENCODING) as handle:
        loaded = json.load(handle)
    if not isinstance(loaded, dict):
        raise ValueError(f"{path.name} must contain a JSON object")
    return loaded


def load_config(path: Path = CONFIG_LOCAL_PATH, example_path: Path = CONFIG_EXAMPLE_PATH) -> AppConfig:
    """Local config wins; falls back to the committed example, then to code defaults.

    A local config written before the provider pool existed has no "providers" key:
    it gets the example's provider presets (no keys) so the manager is not empty.
    """
    example = _read_json(example_path)
    data = _read_json(path) or example
    if PROVIDERS_KEY not in data and not _has_legacy_provider(data):
        data = {**data, PROVIDERS_KEY: example.get(PROVIDERS_KEY, [])}
    return AppConfig.from_dict(data)


def _has_legacy_provider(data: dict[str, Any]) -> bool:
    api = data.get("api")
    return isinstance(api, dict) and api.get("provider", ApiProviderName.NONE.value) != ApiProviderName.NONE.value


def save_config(config: AppConfig, path: Path = CONFIG_LOCAL_PATH) -> None:
    with path.open("w", encoding=CONFIG_ENCODING) as handle:
        json.dump(config.to_dict(), handle, indent=JSON_INDENT, ensure_ascii=False)
