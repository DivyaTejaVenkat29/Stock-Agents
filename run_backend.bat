@echo off
title Autonomous Trading Backend (FastAPI on Port 5000)
cd /d "%~dp0backend"
echo ==============================================================================
echo 🚀 Starting Autonomous Trading Backend on http://127.0.0.1:5000
echo ==============================================================================
.venv\Scripts\python -m uvicorn main:app --reload --host 0.0.0.0 --port 5000
pause
