@echo off
setlocal
set "F1_PROJECT_DIR=%~dp0"
if "%F1_TELEMETRY_VALIDATE_ONLY%"=="1" (
  echo Instalador validado com sucesso.
  exit /b 0
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$p=[IO.Path]::GetFullPath($env:F1_PROJECT_DIR).TrimEnd('\'); $s=Join-Path $p 'init.ps1'; if(-not(Test-Path -LiteralPath $s)){throw 'init.ps1 nao encontrado'}; $d=[Environment]::GetFolderPath('Desktop'); $w=New-Object -ComObject WScript.Shell; $l=$w.CreateShortcut((Join-Path $d 'Iniciar F1 Telemetry 2026.lnk')); $l.TargetPath=$env:SystemRoot+'\System32\WindowsPowerShell\v1.0\powershell.exe'; $l.Arguments='-NoProfile -ExecutionPolicy Bypass -File "'+$s+'"'; $l.WorkingDirectory=$p; $l.Description='Iniciar F1 Telemetry 2026'; $l.Save()"
if errorlevel 1 pause
endlocal
