@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Flash the Raccoon needs Node.js, which is not installed yet.
  echo Get it from https://nodejs.org, install it, then open this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Setting up. This happens once and needs the internet.
  call npm install
  if errorlevel 1 pause & exit /b 1
)
if "%~1"=="dev" (call npm run dev) else (call npm start)
if errorlevel 1 pause
