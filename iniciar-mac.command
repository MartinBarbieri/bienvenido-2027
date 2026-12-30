#!/bin/bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Falta instalar Node.js. Bajalo de https://nodejs.org y volvé a abrir este archivo."; read -r; exit; }
[ -d node_modules/ws ] || npm install || { echo "No se pudo preparar. Revisá internet."; read -r; exit; }
node server.js
