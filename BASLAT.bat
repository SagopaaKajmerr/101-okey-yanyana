@echo off
title 101 Okey Yanyana Sunucusu
cd /d "%~dp0"
echo ==================================================
echo    101 OKEY YANYANA - OTOMATIK KURULUM VE BASLATMA
echo ==================================================
echo.
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [HATA] Bilgisayarinizda Node.js yuklu degil!
    echo Lutfen https://nodejs.org adresinden LTS surumunu indirip kurun.
    pause
    exit /b
)
if not exist "node_modules" (
    echo [1/2] Gerekli paketler yukleniyor (ilk seferde 10-15 sn surer)...
    call npm install
)
echo [2/2] Oyun sunucusu baslatiliyor...
echo Tarayicida http://localhost:3000 aciliyor...
start "" "http://localhost:3000"
node server.js
pause
