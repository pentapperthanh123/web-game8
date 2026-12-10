"""Optional OCR for the captcha prompt on desktop (no DOM text there).

Uses rapidocr-onnxruntime when installed (`pip install rapidocr-onnxruntime`);
otherwise every call returns "" and the classifier falls back to visual cues.
"""

from __future__ import annotations

import logging
import os
import subprocess
import sys
import tempfile
from typing import Any

import cv2
import numpy as np

LOGGER = logging.getLogger(__name__)
TEXT_INDEX_IN_RESULT = 1
WIN_OCR_TIMEOUT_S = 8.0
WIN_OCR_MIN_WIDTH_PX = 1600
WIN_OCR_SMALL_CROP_WIDTH_PX = 600
WIN_OCR_DARK_MEAN_THRESHOLD = 128.0
WIN_OCR_SCRIPT = (
    "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;"
    "$ErrorActionPreference='Stop';"
    "Add-Type -AssemblyName System.Runtime.WindowsRuntime;"
    "$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime];"
    "$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime];"
    "$null=[Windows.Media.Ocr.OcrEngine,Windows.Media.Ocr,ContentType=WindowsRuntime];"
    "$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{"
    "$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.IsGenericMethod}|Select-Object -First 1;"
    "function Await($op,$type){$t=$asTask.MakeGenericMethod($type).Invoke($null,@($op));$t.Wait();return $t.Result};"
    "$f=Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:OCR_IMG)) ([Windows.Storage.StorageFile]);"
    "$s=Await ($f.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType]);"
    "$d=Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder]);"
    "$b=Await ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]);"
    "$e=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages();"
    "if($null -eq $e){$e=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US'))};"
    "if($null -eq $e){exit 0};"
    "$r=Await ($e.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult]);"
    "Write-Output $r.Text"
)


class _WindowsMediaOcr:
    """Built-in Windows 10/11 WinRT OCR fallback when rapidocr-onnxruntime is unavailable (e.g. Python 3.13+)."""

    def __call__(self, image_bgr: np.ndarray) -> tuple[list[tuple[None, str]], None]:
        fd, temp_path = tempfile.mkstemp(suffix=".png")
        os.close(fd)
        try:
            height, width = image_bgr.shape[:2]
            prepared = 255 - image_bgr if float(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY).mean()) < WIN_OCR_DARK_MEAN_THRESHOLD else image_bgr
            if width < WIN_OCR_SMALL_CROP_WIDTH_PX:
                ocr_image = cv2.resize(prepared, None, fx=3.0, fy=3.0, interpolation=cv2.INTER_CUBIC)
            elif width < WIN_OCR_MIN_WIDTH_PX:
                ocr_image = cv2.resize(prepared, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
            else:
                ocr_image = prepared
            if not cv2.imwrite(temp_path, ocr_image):
                return [], None
            env = dict(os.environ, OCR_IMG=temp_path)
            flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            proc = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", WIN_OCR_SCRIPT],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                env=env,
                timeout=WIN_OCR_TIMEOUT_S,
                creationflags=flags,
            )
            text = proc.stdout.strip()
            return ([(None, text)], None) if text else ([], None)
        except (OSError, subprocess.SubprocessError) as error:
            LOGGER.debug("Windows OCR failed: %s", error)
            return [], None
        finally:
            try:
                os.remove(temp_path)
            except OSError:
                pass


class OptionalOcr:
    def __init__(self) -> None:
        self._engine: Any = None
        self._has_tried_loading = False

    def _load(self) -> Any:
        if self._has_tried_loading:
            return self._engine
        self._has_tried_loading = True
        try:
            from rapidocr_onnxruntime import RapidOCR  # type: ignore[import-not-found]
            self._engine = RapidOCR()
            return self._engine
        except ImportError:
            if sys.platform == "win32":
                LOGGER.info("rapidocr-onnxruntime not installed; using Windows built-in OCR fallback")
                self._engine = _WindowsMediaOcr()
                return self._engine
            LOGGER.info("rapidocr-onnxruntime is not installed; OCR disabled")
            return None

    @property
    def is_available(self) -> bool:
        return self._load() is not None

    def read_text(self, image_bgr: np.ndarray) -> str:
        engine = self._load()
        if engine is None or image_bgr.size == 0:
            return ""
        result, _ = engine(image_bgr)
        if not result:
            return ""
        return " ".join(str(line[TEXT_INDEX_IN_RESULT]) for line in result)
