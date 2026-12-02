@echo off
cd /d "%~dp0"
if not exist node_modules\.bin\vite.cmd (
  call npm install --include=dev
  if errorlevel 1 (
    echo Installation failed. Check Node.js and the network connection.
    pause
    exit /b 1
  )
)
call npm run dev
pause
