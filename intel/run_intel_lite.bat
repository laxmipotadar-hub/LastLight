@echo off
REM Vision models only (no LLM download). Same as: run_intel.bat --no-genai
call "%~dp0run_intel.bat" --no-genai %*
