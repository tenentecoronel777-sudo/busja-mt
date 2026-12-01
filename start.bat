@echo off
title BusJa - Onibus em tempo real
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado no PATH.
  pause
  exit /b 1
)
echo.
echo   BusJa - Cuiaba / Varzea Grande
echo   Abra no navegador: http://127.0.0.1:4173
echo   Pressione Ctrl+C para encerrar.
echo.
node server.js
pause
