' ==============================================================================
' Autonomous Multi-Agent Paper-Trading System - Silent Background Launcher
' Runs the APScheduler IST daemon completely invisible in the background.
' No command prompt or terminal window will stay open.
' ==============================================================================

Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "d:\Stock-forecast"

' Path to Python executable in backend venv
strPython = "d:\Stock-forecast\backend\.venv\Scripts\python.exe"
strScript = "d:\Stock-forecast\trading_agents\run_pipeline.py"
strArgs = "--mode daemon"

' 0 = Hide window completely, False = Do not wait for command to finish (Async detached)
WshShell.Run """" & strPython & """ """ & strScript & """ " & strArgs, 0, False

Set WshShell = Nothing
