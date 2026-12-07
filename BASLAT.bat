@echo off
title 101 Okey Yanyana v4.7
cd /d "%~dp0"
echo ==========================================
echo   101 Okey Yanyana v4.7 Baslatiliyor...
echo ==========================================
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [HATA] Node.js bulunamadi! Lutfen https://nodejs.org adresinden yukleyin.
    pause
    exit /b 1
)
if not exist "node_modules" (
    echo Bagimliliklar yukleniyor (npm install)...
    call npm install
)
echo Sunucu aciliyor: http://localhost:3000
start "" "http://localhost:3000"
node server.js
pause
