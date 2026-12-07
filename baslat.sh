#!/bin/bash
cd "$(dirname "$0")"
if [ ! -d "node_modules" ]; then
    npm install
fi
(sleep 1 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null)) &
node server.js
