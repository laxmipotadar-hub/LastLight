@echo off
REM Benchmarks every AI model (5 vision models + the radio LLM) on NPU, GPU and CPU. Run run_intel.bat once first.
cd /d "%~dp0"
.venv\Scripts\python benchmark.py --llm %*
pause
