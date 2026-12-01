@echo off
title BusJa - Parar publicacao automatica
cd /d "%~dp0"
echo.
echo   Removendo tarefas agendadas...
schtasks /delete /tn "BusJa Publicar - Logon" /f
schtasks /delete /tn "BusJa Publicar - Watchdog" /f
echo.
echo   Encerrando processos do site e do tunel...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'localtunnel' -or ($_.CommandLine -match 'server.js' -and $_.CommandLine -match 'bus-ja') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo.
echo   Publicacao automatica desativada.
pause
