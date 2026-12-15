@echo off
REM Last Light - Intel AI PC mode. Double-click to run.
REM First run: creates a Python environment, installs OpenVINO, downloads the models.
cd /d "%~dp0"
where python >nul 2>nul || (echo Python is not installed. Get Python 3.10-3.12 from python.org and tick "Add to PATH". & pause & exit /b 1)
if not exist ".venv\Scripts\python.exe" (
  echo Creating Python environment...
  python -m venv .venv || (pause & exit /b 1)
  .venv\Scripts\python -m pip install --upgrade pip
  .venv\Scripts\python -m pip install -r requirements.txt || (pause & exit /b 1)
)
if not exist "models\head-pose-estimation-adas-0001.xml" (
  .venv\Scripts\python download_models.py || (pause & exit /b 1)
)
.venv\Scripts\python intel_tracker.py %*
pause
