param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectPath = $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 22.12 ou superior não foi encontrado.' }
Push-Location $projectPath
try {
  if (-not (Test-Path -LiteralPath (Join-Path $projectPath 'node_modules'))) { & npm.cmd ci; if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências.' } }
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o projeto.' }
  $process = Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','start' -WorkingDirectory $projectPath -WindowStyle Hidden -PassThru
  $deadline = [DateTime]::UtcNow.AddSeconds(30)
  do {
    Start-Sleep -Milliseconds 300
    try { $response = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing -TimeoutSec 2 } catch { $response = $null }
  } while ($null -eq $response -and [DateTime]::UtcNow -lt $deadline -and -not $process.HasExited)
  if ($null -eq $response) { throw 'O servidor não respondeu na porta 3000.' }
  if (-not $NoBrowser) { Start-Process 'http://127.0.0.1:3000/' }
  Write-Output "F1 Telemetry iniciado. Processo $($process.Id)."
} finally { Pop-Location }
