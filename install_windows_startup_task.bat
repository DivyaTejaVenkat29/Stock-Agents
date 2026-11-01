@echo off
:: ==============================================================================
:: Autonomous Multi-Agent Trading System - Auto-Startup Registrator
:: Copies silent background launcher into Windows Startup folder
:: ==============================================================================

echo [1/2] Registering Stock Forecast & Multi-Agent Trading System in Windows Startup...
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "LAUNCHER_SRC=%~dp0start_full_application_silent.vbs"

if exist "%LAUNCHER_SRC%" (
    copy /Y "%LAUNCHER_SRC%" "%STARTUP_DIR%\Start_Autonomous_Trading_App.vbs" >nul
    echo [2/2] SUCCESS! Registered in: %STARTUP_DIR%
    echo The Web Dashboard (Port 4000), Backend API (Port 5000), and Trading Agents will now auto-start on system boot.
) else (
    echo [ERROR] Could not find launcher at %LAUNCHER_SRC%
)

pause
