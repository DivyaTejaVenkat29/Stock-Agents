@echo off
:: ==============================================================================
:: Autonomous Multi-Agent Trading System - Auto-Startup Registrator
:: Copies silent background launcher into Windows Startup folder
:: ==============================================================================

echo [1/2] Registering Autonomous Multi-Agent Trading Engine in Windows Startup...
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "LAUNCHER_SRC=%~dp0start_trading_daemon_silent.vbs"

if exist "%LAUNCHER_SRC%" (
    copy /Y "%LAUNCHER_SRC%" "%STARTUP_DIR%\Start_Autonomous_Trading_Daemon.vbs" >nul
    echo [2/2] SUCCESS! Registered in: %STARTUP_DIR%
    echo The trading agents will now auto-start in the background on system boot.
) else (
    echo [ERROR] Could not find launcher at %LAUNCHER_SRC%
)

pause
