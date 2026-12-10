"""Provider pool: round-robin API keys per provider, cooldown on failure, fallback across providers.

The pool knows nothing about HTTP. Backends raise:
- ProviderKeyError  -> this key is unusable for a while (429/402/401/403/timeout): cool it, try the next key.
- ProviderCallError -> this provider cannot answer (bad response, unsupported): try the next provider.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from enum import Enum
from typing import Callable, TypeVar

from core.cancellation import StopCheck, never_stop, raise_if_stopped
from core.config import ProviderConfig

MASK_VISIBLE_CHARS = 4
MASK_MIN_LENGTH = 10
MASK_FILL = "…"


class KeyFailure(str, Enum):
    RATE_LIMITED = "rate_limited"  # HTTP 429 / provider "too many requests"
    NO_CREDIT = "no_credit"  # HTTP 402 / zero balance
    UNAUTHORIZED = "unauthorized"  # HTTP 401/403 / invalid key
    TIMEOUT = "timeout"  # network timeout / connection refused
    SERVER_ERROR = "server_error"  # HTTP 5xx

    @property
    def label(self) -> str:
        return KEY_FAILURE_LABELS[self]


KEY_COOLDOWN_S: dict[KeyFailure, float] = {
    KeyFailure.RATE_LIMITED: 60.0,
    KeyFailure.NO_CREDIT: 3600.0,
    KeyFailure.UNAUTHORIZED: 6 * 3600.0,
    KeyFailure.TIMEOUT: 0.0,
    KeyFailure.SERVER_ERROR: 0.0,
}

KEY_FAILURE_LABELS: dict[KeyFailure, str] = {
    KeyFailure.RATE_LIMITED: "429 rate limit",
    KeyFailure.NO_CREDIT: "402 hết credit",
    KeyFailure.UNAUTHORIZED: "401/403 key sai hoặc bị khoá",
    KeyFailure.TIMEOUT: "timeout / mất kết nối",
    KeyFailure.SERVER_ERROR: "lỗi server 5xx",
}

NOTICE_KEY_COOLDOWN = "🔑 {provider} key {key}: {reason} → nghỉ {seconds:.0f}s, đổi key/provider"
NOTICE_KEY_SWITCH = "🔑 {provider} key {key}: {reason} → đổi liền key khác"
NOTICE_PROVIDER_FAILED = "🔀 {provider} lỗi: {error} → chuyển provider kế tiếp"
EXHAUSTED_NO_PROVIDER = "Không có provider nào bật + có key cho loại captcha này"
EXHAUSTED_ALL_FAILED = "Hết provider/key khả dụng: {details}"
EXHAUSTED_ALL_COOLING = "{provider}: mọi key đang nghỉ"


class ProviderCallError(Exception):
    """The provider could not answer this request; the pool moves to the next provider."""


class ProviderKeyError(ProviderCallError):
    """The API key itself is unusable right now; the pool cools it down and moves to the next key."""

    def __init__(self, message: str, failure: KeyFailure, retry_after_s: float | None = None) -> None:
        super().__init__(message)
        self.failure = failure
        self.retry_after_s = retry_after_s


class PoolExhaustedError(Exception):
    """Every enabled provider and key failed or is cooling down."""


def mask_key(key: str) -> str:
    if len(key) < MASK_MIN_LENGTH:
        return MASK_FILL
    return f"{key[:MASK_VISIBLE_CHARS]}{MASK_FILL}{key[-MASK_VISIBLE_CHARS:]}"


ResultT = TypeVar("ResultT")
ProviderFilter = Callable[[ProviderConfig], bool]
ProviderOperation = Callable[[ProviderConfig, str], ResultT]


@dataclass(frozen=True)
class CooldownEntry:
    until: float
    failure: KeyFailure


class ProviderPool:
    """Thread-safe; one instance lives as long as one solver registry (one pipeline run)."""

    def __init__(
        self,
        providers: list[ProviderConfig],
        notify: Callable[[str], None] | None = None,
        clock: Callable[[], float] = time.monotonic,
        should_stop: StopCheck = never_stop,
    ) -> None:
        usable = [provider for provider in providers if provider.is_usable]
        self._providers = sorted(usable, key=lambda provider: provider.priority)  # stable: keeps list order on ties
        self._notify = notify or (lambda _message: None)
        self._clock = clock
        self._should_stop = should_stop
        self._lock = threading.Lock()
        self._cursors: dict[str, int] = {provider.id: 0 for provider in self._providers}
        self._cooldowns: dict[tuple[str, str], CooldownEntry] = {}

    @property
    def providers(self) -> list[ProviderConfig]:
        return list(self._providers)

    def has_provider(self, supports: ProviderFilter) -> bool:
        return any(supports(provider) for provider in self._providers)

    def available_keys(self, provider: ProviderConfig) -> list[str]:
        """Keys not cooling down, in round-robin order starting at the provider's cursor."""
        with self._lock:
            now = self._clock()
            start = self._cursors.get(provider.id, 0)
            keys = provider.api_keys
            ordered = [keys[(start + offset) % len(keys)] for offset in range(len(keys))]
            return [key for key in ordered if not self._is_cooling(provider.id, key, now)]

    def run(self, supports: ProviderFilter, operation: ProviderOperation[ResultT]) -> ResultT:
        candidates = [provider for provider in self._providers if supports(provider)]
        if not candidates:
            raise PoolExhaustedError(EXHAUSTED_NO_PROVIDER)
        failures: list[str] = []
        for provider in candidates:
            keys = self.available_keys(provider)
            if not keys:
                failures.append(EXHAUSTED_ALL_COOLING.format(provider=provider.display_name))
                continue
            for key in keys:
                raise_if_stopped(self._should_stop)  # each call may take seconds; do not start another after Stop
                self._advance_cursor(provider, key)
                try:
                    return operation(provider, key)
                except ProviderKeyError as error:
                    self._cool_down(provider, key, error)
                    failures.append(f"{provider.display_name}/{mask_key(key)}: {error.failure.label}")
                except ProviderCallError as error:
                    self._notify(NOTICE_PROVIDER_FAILED.format(provider=provider.display_name, error=error))
                    failures.append(f"{provider.display_name}: {error}")
                    break  # a non-key error would repeat with every key of this provider
        raise PoolExhaustedError(EXHAUSTED_ALL_FAILED.format(details="; ".join(failures)))

    # ---------- internals ----------
    def _is_cooling(self, provider_id: str, key: str, now: float) -> bool:
        entry = self._cooldowns.get((provider_id, key))
        return entry is not None and entry.until > now

    def _advance_cursor(self, provider: ProviderConfig, used_key: str) -> None:
        with self._lock:
            self._cursors[provider.id] = (provider.api_keys.index(used_key) + 1) % len(provider.api_keys)

    def _cool_down(self, provider: ProviderConfig, key: str, error: ProviderKeyError) -> None:
        seconds = max(KEY_COOLDOWN_S[error.failure], error.retry_after_s or 0.0)
        if seconds > 0:
            with self._lock:
                self._cooldowns[(provider.id, key)] = CooldownEntry(self._clock() + seconds, error.failure)
            self._notify(
                NOTICE_KEY_COOLDOWN.format(
                    provider=provider.display_name, key=mask_key(key), reason=error.failure.label, seconds=seconds
                )
            )
            return
        self._notify(
            NOTICE_KEY_SWITCH.format(provider=provider.display_name, key=mask_key(key), reason=error.failure.label)
        )
