@echo off
title BusJa - Publicar (busja-mt)
cd /d "%~dp0"

echo.
echo   Publicando BusJa...
echo   Site local:  http://127.0.0.1:4173
echo   Site publico: https://busja-mt.loca.lt
echo.
echo   Deixe esta janela aberta. Para encerrar, pressione Ctrl+C.
echo.

where node >nul 2>&1
if errorlevel 1 ( echo Node.js nao encontrado. & pause & exit /b 1 )

start "BusJa servidor" cmd /c "node server.js"
timeout /t 2 >nul

npx --yes localtunnel --port 4173 --subdomain busja-mt
pause
