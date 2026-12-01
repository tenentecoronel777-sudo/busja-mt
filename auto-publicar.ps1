# BusJá — mantém o servidor e o túnel público busja-mt ativos.
# Sem custo, sem conta. Chamado por tarefas agendadas do Windows.
$dir = $PSScriptRoot
if (-not $dir) { $dir = (Get-Location).Path }
$log = Join-Path $dir 'publicar-log.txt'
$node = 'C:\Program Files\nodejs\node.exe'
$npx = 'C:\Program Files\nodejs\npx.cmd'
$server = Join-Path $dir 'server.js'

function Write-Log([string]$message) {
  $line = '{0} {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message
  Add-Content -Path $log -Value $line -ErrorAction SilentlyContinue
}

try {
  $listening = Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue
  if (-not $listening) {
    if (Test-Path $node) {
      Start-Process -FilePath $node -ArgumentList ('"{0}"' -f $server) -WorkingDirectory $dir -WindowStyle Hidden
      Write-Log 'servidor iniciado'
    } else {
      Write-Log 'ERRO: node.exe nao encontrado'
    }
  }

  $healthy = $false
  try {
    $response = Invoke-WebRequest 'https://busja-mt.loca.lt/api/status' -UseBasicParsing -TimeoutSec 12 -Headers @{ 'bypass-tunnel-reminder' = 'true' }
    $healthy = ($response.StatusCode -eq 200)
  } catch {
    $healthy = $false
  }

  if (-not $healthy) {
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
      $_.CommandLine -match 'localtunnel' -and $_.CommandLine -match 'busja-mt'
    } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
    if (Test-Path $npx) {
      Start-Process -FilePath $npx -ArgumentList '--yes localtunnel --port 4173 --subdomain busja-mt' -WindowStyle Hidden
      Write-Log 'tunel busja-mt reiniciado (URL nao respondia)'
    } else {
      Write-Log 'ERRO: npx.cmd nao encontrado'
    }
  }
} catch {
  Write-Log ('ERRO: ' + $_.Exception.Message)
}
