' ==============================================================================
' Autonomous Stock Forecast & Multi-Agent Trading System - Silent Launcher
' Starts both the FastAPI Backend API (Port 5000) and Next.js Web UI (Port 4000)
' completely invisible in the background on Windows system boot.
' ==============================================================================

Set WshShell = CreateObject("WScript.Shell")

' 1. Start FastAPI Backend API (Port 5000) with Background Trading Scheduler
WshShell.CurrentDirectory = "d:\Stock-forecast\backend"
strBackendCmd = """d:\Stock-forecast\backend\.venv\Scripts\python.exe"" -m uvicorn main:app --host 0.0.0.0 --port 5000"
WshShell.Run strBackendCmd, 0, False

WScript.Sleep 2000

' 2. Start Next.js Frontend Web Dashboard (Port 4000)
WshShell.CurrentDirectory = "d:\Stock-forecast"
strFrontendCmd = "cmd.exe /c npm run dev"
WshShell.Run strFrontendCmd, 0, False

Set WshShell = Nothing
