@echo off
title BusJa - Instalar publicacao automatica
cd /d "%~dp0"
echo.
echo   Criando tarefas agendadas (sem admin)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar-publicacao.ps1"
echo.
echo   Endereco: https://busja-mt.loca.lt
echo.
pause
