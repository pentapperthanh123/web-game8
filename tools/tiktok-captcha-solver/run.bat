@echo off
rem Usage: run.bat [setup^|start^|test]   (default: start; auto-setup on first run)
setlocal EnableExtensions
cd /d "%~dp0"
set "PYTHONUTF8=1"
set "VENV_DIR=.venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
set "VENV_PYW=%VENV_DIR%\Scripts\pythonw.exe"
set "ACTION=%~1"
if "%ACTION%"=="" set "ACTION=start"

if /i "%ACTION%"=="setup" goto setup
if not exist "%VENV_PY%" call :install || goto fail
if /i "%ACTION%"=="start" goto start
if /i "%ACTION%"=="test" goto test
echo Unknown action "%ACTION%". Use: setup ^| start ^| test
exit /b 2

:setup
call :install || goto fail
echo [setup] Done.
exit /b 0

:start
if exist "%VENV_PYW%" (
  start "" "%VENV_PYW%" main.py
  exit /b 0
)
"%VENV_PY%" main.py
if errorlevel 1 pause
exit /b %errorlevel%

:test
"%VENV_PY%" -m pytest -q
exit /b %errorlevel%

:install
if not exist "%VENV_PY%" (
  echo [setup] Creating virtual environment in %VENV_DIR% ...
  py -3 -m venv "%VENV_DIR%" 2>nul || python -m venv "%VENV_DIR%" || exit /b 1
)
"%VENV_PY%" -m pip install --upgrade pip || exit /b 1
"%VENV_PY%" -m pip install -r requirements.txt || exit /b 1
if not exist config.local.json copy /y config.example.json config.local.json >nul
exit /b 0

:fail
echo [error] Setup failed. Check that Python 3.10+ is installed and on PATH.
exit /b 1
