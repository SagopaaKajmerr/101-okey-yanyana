#!/usr/bin/env bash
cd "$(dirname "$0")"
echo "=========================================="
echo "  101 Okey Yanyana v4.7 Baslatiliyor..."
echo "=========================================="
if ! command -v node &> /dev/null; then
  echo "[HATA] Node.js bulunamadi! Lutfen Node.js yukleyin."
  exit 1
fi
if [ ! -d "node_modules" ]; then
  echo "Bagimliliklar yukleniyor (npm install)..."
  npm install
fi
echo "Sunucu aciliyor: http://localhost:3000"
node server.js
