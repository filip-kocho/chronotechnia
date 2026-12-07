@echo off
rem Chronotechnia launcher: double-click to start the game on this computer.
rem It installs the packages the first time, starts the local game server and opens the game in your browser.
rem Close this window to stop the server.
title Chronotechnia
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this launcher again.
  pause
  exit /b 1
)

rem Already running? Just open the game.
netstat -ano | findstr /r /c:":5173 .*LISTENING" >nul
if not errorlevel 1 (
  echo Chronotechnia is already running - opening it in your browser.
  start "" http://localhost:5173/
  exit /b 0
)

if not exist node_modules (
  echo First start: installing packages, this takes a minute...
  call npm install
  if errorlevel 1 (
    echo Installing the packages failed - see the messages above.
    pause
    exit /b 1
  )
)

echo Starting Chronotechnia at http://localhost:5173/ - the browser opens when it is ready.
echo Close this window to stop the game server.
call npm run dev -- --port 5173 --open
pause
