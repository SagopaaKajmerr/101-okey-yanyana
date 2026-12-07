#!/bin/bash
cd "$(dirname "$0")"
echo "=================================================="
echo "   101 OKEY YANYANA - OTOMATIK KURULUM VE BASLATMA"
echo "=================================================="
if ! command -v node &> /dev/null; then
    echo "[HATA] Node.js yuklu degil! Lutfen https://nodejs.org adresinden kurun."
    exit 1
fi
if [ ! -d "node_modules" ]; then
    echo "[1/2] Gerekli paketler yukleniyor..."
    npm install
fi
echo "[2/2] Oyun sunucusu http://localhost:3000 adresinde baslatiliyor..."
(sleep 1 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null)) &
node server.js
