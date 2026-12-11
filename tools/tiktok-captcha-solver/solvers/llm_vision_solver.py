"""Vision-LLM backends (Gemini, OpenRouter, Qwen/DashScope, any OpenAI-compatible URL).

The model sees the captcha image(s) and must answer one JSON object. Coordinates are
asked on a 0..1000 grid (what Gemini / Qwen-VL are trained on); normalize_coordinate
also accepts 0..1 fractions or raw pixels, so a model that ignores the grid still works.

Accuracy is lower than a dedicated service, so in the pool give LLM providers a
priority after SadCaptcha when you have both; for slide/rotate the local OpenCV
result is tried first anyway.
"""

from __future__ import annotations

import json
import re
from abc import abstractmethod
from string import Template
from typing import Any

from core.constants import APP_NAME, ProviderType
from core.types import CaptchaType, Point
from solvers.api_client import (
    ApiError,
    CaptchaBackend,
    IconRequest,
    png_size,
    require_number,
    send_request,
)

HTTP_POST = "POST"
HTTP_GET = "GET"
PNG_MIME = "image/png"
LLM_TEMPERATURE = 0
LLM_MAX_TOKENS = 4096  # a cap, not a cost: reasoning models spend tokens thinking before the JSON
PING_MAX_TOKENS = 512
PING_PROMPT = "Reply with OK."
FINISH_REASON_LENGTH = "length"
OPENROUTER_REASONING = {"effort": "low", "exclude": True}
OUT_OF_TOKENS = "{name}: model {model} dùng hết {tokens} token cho phần suy nghĩ, chưa kịp trả lời"
PING_OK = "OK · model {model}"
GRID_SCALE = 1000.0
FRACTION_SCALE = 1.0
FULL_TURN_DEG = 360.0
OBJECT_3D_POINTS = 2
JSON_FENCE_PATTERN = re.compile(r"```(?:json)?\s*(.*?)```", re.DOTALL | re.IGNORECASE)
ANGLE_CLEAN_PATTERN = re.compile(r"[-+]?\d+(?:\.\d+)?")

GRID_RULES = (
    "Coordinates use a 0-1000 grid over the WHOLE image: x=0 left edge, x=1000 right edge, "
    "y=0 top edge, y=1000 bottom edge. Answer with ONE JSON object only, no prose, no markdown."
)
PROMPT_OBJECT_3D = Template(
    "This is a captcha image with several 3D objects. Exactly two objects have the same shape "
    "(color and rotation may differ). Find those two and give the center of each. "
    f'{GRID_RULES} Format: {{"points": [{{"x": 0, "y": 0}}, {{"x": 0, "y": 0}}]}}'
)
PROMPT_ICON = Template(
    "This is a whole captcha dialog. The instruction text at the top asks to click some icons or "
    "characters inside the picture in a given order.$hint Give the center of every target, in the "
    "exact order the instruction asks. "
    f'{GRID_RULES} Format: {{"points": [{{"x": 0, "y": 0}}, ...]}}'
)
ICON_HINT = Template(' The instruction reads: "$challenge".')
PROMPT_ROTATE = Template(
    "Visual geometric alignment task. You are given either a single composite circular picture "
    "(an inner circular disc rotated out of alignment inside a fixed outer ring) or two separate "
    "images (first: outer ring, second: inner disc). "
    "Step 1: Identify the upright subject/horizon inside the inner disc and where its true top "
    "(12 o'clock) is currently pointing. "
    "Step 2: Compute the exact degrees (0 to 360) the inner disc must rotate CLOCKWISE to bring "
    "its true top back to 12 o'clock so all colors, horizon lines, and edges across the circular "
    "seam align seamlessly with the outer ring (e.g., if the inner disc's top is at 9 o'clock, "
    "rotate 90 degrees clockwise; if at 6 o'clock, 180 degrees; if at 3 o'clock, 270 degrees). "
    "Answer with ONE JSON object only, no prose, no markdown: "
    '{"current_top": "<clock position>", "angle": <0-360>}'
)
PROMPT_SLIDE = Template(
    "Slide-puzzle captcha background. There is one puzzle-piece shaped gap (a darker or "
    "outlined hole) in the picture. Give the x of the gap's LEFT edge. "
    f'{GRID_RULES} Format: {{"gap_x": 0}}'
)


# ---------- answer parsing ----------
def extract_json_object(text: str) -> dict[str, Any]:
    """Pull the first JSON object out of a model reply (tolerates ``` fences and prose around it)."""
    fenced = JSON_FENCE_PATTERN.search(text)
    candidate = fenced.group(1) if fenced else text
    start, end = candidate.find("{"), candidate.rfind("}")
    if start < 0 or end <= start:
        raise ApiError(f"LLM không trả về JSON: {text[:200]}")
    try:
        parsed = json.loads(candidate[start : end + 1])
    except json.JSONDecodeError as error:
        raise ApiError(f"LLM trả về JSON lỗi: {text[:200]}") from error
    if not isinstance(parsed, dict):
        raise ApiError(f"LLM trả về JSON không phải object: {text[:200]}")
    return parsed


def detect_grid_scale(values: list[float]) -> float | None:
    """0..1 fractions or the 0..1000 grid we asked for; None = raw pixels (model ignored the grid)."""
    peak = max(values, default=0.0)
    if peak <= FRACTION_SCALE:
        return FRACTION_SCALE
    if peak <= GRID_SCALE:
        return GRID_SCALE
    return None


def clamp_unit(value: float) -> float:
    return min(1.0, max(0.0, value))


def parse_points(payload: dict[str, Any], size: tuple[int, int]) -> list[Point]:
    raw_points = payload.get("points")
    if not isinstance(raw_points, list) or not raw_points:
        raise ApiError(f"LLM không trả về điểm nào: {payload}")
    pairs = [(require_number(point, "x"), require_number(point, "y")) for point in raw_points]
    grid = detect_grid_scale([value for pair in pairs for value in pair])
    width, height = size
    x_divisor = grid or width
    y_divisor = grid or height
    return [(clamp_unit(x / x_divisor), clamp_unit(y / y_divisor)) for x, y in pairs]


def parse_fraction(payload: dict[str, Any], key: str, extent: int) -> float:
    value = require_number(payload, key)
    return clamp_unit(value / (detect_grid_scale([value]) or extent))


def parse_rotation_angle(payload: dict[str, Any]) -> float:
    raw = payload.get("angle")
    if isinstance(raw, str):
        match = ANGLE_CLEAN_PATTERN.search(raw)
        if match:
            payload = {**payload, "angle": float(match.group(0))}
    return require_number(payload, "angle") % FULL_TURN_DEG


# ---------- backends ----------
class LlmVisionBackend(CaptchaBackend):
    supported_types = frozenset({CaptchaType.SLIDE, CaptchaType.ROTATE, CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK})

    @property
    def _base_url(self) -> str:
        return self._provider.base_url.rstrip("/")

    @abstractmethod
    def _complete(self, prompt: str, images_b64: list[str]) -> str:
        """Send one prompt + PNG images, return the model's text reply."""

    def _ask_json(self, prompt: str, images_b64: list[str]) -> dict[str, Any]:
        return extract_json_object(self._complete(prompt, images_b64))

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        points = parse_points(self._ask_json(PROMPT_OBJECT_3D.substitute(), [image_b64]), size)
        if len(points) < OBJECT_3D_POINTS:
            raise ApiError(f"{self.name} chỉ trả về {len(points)} điểm, cần {OBJECT_3D_POINTS}")
        return points[:OBJECT_3D_POINTS]

    def solve_icon(self, request: IconRequest) -> list[Point]:
        hint = ICON_HINT.substitute(challenge=request.challenge) if request.challenge else ""
        payload = self._ask_json(PROMPT_ICON.substitute(hint=hint), [request.frame_b64])
        return parse_points(payload, request.frame_size)

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        images = [outer_b64]
        if inner_b64 and inner_b64 != outer_b64:
            images.append(inner_b64)
        payload = self._ask_json(PROMPT_ROTATE.substitute(), images)
        return parse_rotation_angle(payload)

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        # One image is enough: the gap is visible on the background; the piece adds little for an LLM.
        width, _ = png_size(puzzle_b64)
        return parse_fraction(self._ask_json(PROMPT_SLIDE.substitute(), [puzzle_b64]), "gap_x", width)


class GeminiBackend(LlmVisionBackend):
    """Google Generative Language API: POST {base}/models/{model}:generateContent."""

    provider_type = ProviderType.GEMINI.value
    KEY_HEADER = "x-goog-api-key"
    JSON_MIME = "application/json"

    @property
    def _headers(self) -> dict[str, str]:
        return {self.KEY_HEADER: self._api_key}

    def _complete(self, prompt: str, images_b64: list[str]) -> str:
        parts: list[dict[str, Any]] = [{"text": prompt}]
        parts += [{"inline_data": {"mime_type": PNG_MIME, "data": image}} for image in images_b64]
        body = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"temperature": LLM_TEMPERATURE, "responseMimeType": self.JSON_MIME},
        }
        url = f"{self._base_url}/models/{self._provider.model}:generateContent"
        result = send_request(HTTP_POST, url, self.name, self._timeout_s, json=body, headers=self._headers)
        candidates = result.get("candidates") or []
        content = candidates[0].get("content", {}) if candidates else {}
        text = "".join(part.get("text", "") for part in content.get("parts", []) if isinstance(part, dict))
        if not text:
            raise ApiError(f"{self.name} không trả lời (bị chặn hoặc rỗng): {str(result)[:200]}")
        return text

    def ping(self) -> str:
        url = f"{self._base_url}/models/{self._provider.model}"  # metadata call: proves key + model, costs no tokens
        send_request(HTTP_GET, url, self.name, self._timeout_s, headers=self._headers)
        return PING_OK.format(model=self._provider.model)


class OpenAICompatibleBackend(LlmVisionBackend):
    """POST {base}/chat/completions with image_url data URLs (OpenRouter, DashScope, vLLM, ...)."""

    provider_type = ProviderType.OPENAI_COMPATIBLE.value
    TITLE_HEADER = "X-Title"

    @property
    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._api_key}", self.TITLE_HEADER: APP_NAME}

    def _complete(self, prompt: str, images_b64: list[str]) -> str:
        return self._chat(prompt, images_b64, LLM_MAX_TOKENS)

    def _chat(self, prompt: str, images_b64: list[str], max_tokens: int) -> str:
        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        content += [
            {"type": "image_url", "image_url": {"url": f"data:{PNG_MIME};base64,{image}"}} for image in images_b64
        ]
        body = {
            "model": self._provider.model,
            "messages": [{"role": "user", "content": content}],
            "temperature": LLM_TEMPERATURE,
            "max_tokens": max_tokens,
            **self._extra_body(),
        }
        url = f"{self._base_url}/chat/completions"
        result = send_request(HTTP_POST, url, self.name, self._timeout_s, json=body, headers=self._headers)
        choices = result.get("choices") or []
        choice = choices[0] if choices and isinstance(choices[0], dict) else {}
        message = choice.get("message") or {}
        text = message.get("content") if isinstance(message, dict) else None
        if isinstance(text, str) and text:
            return text
        if choice.get("finish_reason") == FINISH_REASON_LENGTH:
            raise ApiError(OUT_OF_TOKENS.format(name=self.name, model=self._provider.model, tokens=max_tokens))
        raise ApiError(f"{self.name} không trả lời: {str(result)[:200]}")

    def _extra_body(self) -> dict[str, Any]:
        """Vendor-specific request fields; plain OpenAI-compatible servers get none."""
        return {}

    def ping(self) -> str:
        self._chat(PING_PROMPT, [], PING_MAX_TOKENS)
        return PING_OK.format(model=self._provider.model)


class OpenRouterBackend(OpenAICompatibleBackend):
    provider_type = ProviderType.OPENROUTER.value

    def _extra_body(self) -> dict[str, Any]:
        # Reasoning models (e.g. Nemotron VL) otherwise burn the whole budget thinking and return no content.
        return {"reasoning": OPENROUTER_REASONING}