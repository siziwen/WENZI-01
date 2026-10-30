@echo off
rem ---------------------------------------------------------------
rem  ziwei-doushu local server (production mode, no window).
rem  Started by ..\??????.cmd through _launch.ps1.
rem  ASCII only on purpose: must work under any console codepage.
rem ---------------------------------------------------------------
setlocal
cd /d "%~dp0"
set "NEXT_TELEMETRY_DISABLED=1"
set "PORT=3000"
echo [%date% %time%] starting next start on port %PORT% >> "%~dp0.server.log"
call npm run start -- --port %PORT% >> "%~dp0.server.log" 2>&1
echo [%date% %time%] exited with %errorlevel% >> "%~dp0.server.log"