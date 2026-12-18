@echo off
title QR Menu + WhatsApp Order - Start
cd /d "%~dp0"
echo ================================================
echo   QR MENU + WHATSAPP ORDER
echo   React frontend + Node.js backend
echo ================================================
echo.
if not exist "node_modules" (
  echo Packages install ho rahe hain, thoda intezaar karein...
  call npm install
  if errorlevel 1 (
    echo.
    echo Install mein masla aaya, aik dafa phir try kar raha hoon...
    call npm install
  )
)
echo.
echo Dono server start ho rahe hain:
echo   Website (frontend): http://localhost:5175
echo   Backend (API):      http://localhost:5000
echo.
start "QR Menu Servers" cmd /k "npm run dev"
timeout /t 6 /nobreak >nul
start http://localhost:5175
echo.
echo Browser mein website khul jayegi: http://localhost:5175
echo Band karne ke liye "QR Menu Servers" wala kaala terminal band kar dein.
echo.
pause
