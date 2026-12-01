@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Aventics WorkTrack Desktop
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is required.
  goto :fail
)
if not exist "node_modules\electron\dist\electron.exe" (
  call npm ci
  if errorlevel 1 goto :fail
)
rem Build current sources; never silently open stale UI output.
call npm run build
if errorlevel 1 goto :fail
call npm run desktop
if errorlevel 1 goto :fail
exit /b 0
:fail
echo WorkTrack could not start. Review the messages above.
pause
exit /b 1
