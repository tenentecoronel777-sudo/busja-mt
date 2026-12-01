$dir = 'C:\Users\santhiago\Documents\Projeto Padrão\bus-ja'
$script = Join-Path $dir 'auto-publicar.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $script)

$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
Register-ScheduledTask -TaskName 'BusJa Publicar - Logon' -Action $action -Trigger $logon -Force | Out-Null

$repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName 'BusJa Publicar - Watchdog' -Action $action -Trigger $repeat -Force | Out-Null

Get-ScheduledTask -TaskName 'BusJa Publicar*' | Select-Object TaskName,State | Format-Table -AutoSize
