' ==============================================================================
' Persistent FastAPI Backend API Launcher (Port 5000)
' Spawns python uvicorn as a detached background process in Windows.
' ==============================================================================

Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "d:\Stock-forecast\backend"
strCmd = """d:\Stock-forecast\backend\.venv\Scripts\python.exe"" -m uvicorn main:app --host 0.0.0.0 --port 5000"
WshShell.Run strCmd, 0, False
Set WshShell = Nothing

