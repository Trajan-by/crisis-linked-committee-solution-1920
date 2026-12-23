@echo off
cd /d "%~dp0"
title 1920 Committee Chair Console

set "NODE="
if exist "%~dp0node\node.exe" set "NODE=%~dp0node\node.exe"
if not defined NODE (
  where node >nul 2>nul && set "NODE=node"
)
if not defined NODE (
  echo.
  echo   [ERROR] Node.js runtime not found.
  echo   Make sure the "node" folder is extracted next to this file.
  echo   Antivirus software may have quarantined node\node.exe.
  echo   Or install Node.js from https://nodejs.org
  echo.
  pause
  exit /b 1
)

chcp 65001 >nul
echo.
echo   Starting server ...
echo   Local :  http://127.0.0.1:8741
echo   LAN   :  http://THIS-PC-IP:8741
echo   Close this window to stop.
echo.
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8741"
"%NODE%" server.js

echo.
echo   Server stopped.
pause