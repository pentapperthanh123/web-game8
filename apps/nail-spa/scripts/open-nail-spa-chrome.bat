@echo off
rem Opens the Nail & Spa admin (port 8041, with the live preview) in Chrome with its own profile, so a disabled-GPU state in the
rem everyday profile (or an IDE's built-in browser) cannot block WebGL. Start "pnpm dev:nail" first.
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
set "PROFILE=%LOCALAPPDATA%\nail-spa-chrome"
set "URL=http://localhost:8041/"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (
  echo Chrome not found. Open %URL% in Chrome or Edge manually.
  exit /b 1
)
start "" "%CHROME%" --user-data-dir="%PROFILE%" --ignore-gpu-blocklist "%URL%"
