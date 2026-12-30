@echo off
cd /d "%~dp0"
if exist "runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
where node >nul 2>nul || (echo Falta instalar Node.js. Bajalo de https://nodejs.org y volve a abrir este archivo. & pause & exit /b)
if not exist "node_modules\ws" (
  echo Preparando el juego por primera vez...
  call npm install || (echo No se pudo preparar. Revisa internet y proba de nuevo. & pause & exit /b)
)
node server.js
pause
