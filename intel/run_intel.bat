@echo off
REM Last Light - Intel AI PC engine. Double-click to run.
REM First run: creates a Python environment, installs OpenVINO + OpenVINO GenAI, downloads the Intel models (and a ~1 GB LLM).
REM Options: run_intel.bat --no-genai   (vision only)    --device GPU    --camera 1    --no-browser
cd /d "%~dp0"
title Last Light - Intel AI PC engine
where python >nul 2>nul || (echo Python is not installed. Get Python 3.10-3.12 from python.org and tick "Add to PATH". & pause & exit /b 1)
if not exist ".venv\Scripts\python.exe" (
  echo Creating Python environment...
  python -m venv .venv || (pause & exit /b 1)
)
.venv\Scripts\python -m pip install -q --upgrade pip
.venv\Scripts\python -m pip install -q -r requirements.txt || (pause & exit /b 1)
echo %* | find /i "--no-genai" >nul
if errorlevel 1 (
  .venv\Scripts\python download_models.py --genai || (pause & exit /b 1)
) else (
  .venv\Scripts\python download_models.py || (pause & exit /b 1)
)
.venv\Scripts\python intel_tracker.py %*
pause
