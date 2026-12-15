@echo off
REM Benchmarks the head-tracking models on NPU, GPU and CPU. Run run_intel.bat once first.
cd /d "%~dp0"
.venv\Scripts\python benchmark.py %*
pause
