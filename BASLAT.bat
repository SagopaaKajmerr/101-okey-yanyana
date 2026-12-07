@echo off
title 101 Okey Yanyana v4.6 - Made by Semih Ipek
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [HATA] Node.js yuklu degil! https://nodejs.org adresinden kurun.
    pause
    exit /b
)
if not exist "node_modules" (
    call npm install
)
start "" "http://localhost:3000"
node server.js
pause
