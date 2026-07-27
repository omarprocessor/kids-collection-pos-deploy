# Install OPS Device Service on Windows (portable zip / SFX).
param(
    [string]$InstallRoot = ''
)

$ErrorActionPreference = "Stop"
if (-not $InstallRoot) {
    $InstallRoot = $PSScriptRoot
}
$InstallRoot = (Resolve-Path -LiteralPath $InstallRoot).Path

$post = Join-Path $InstallRoot "post-install.ps1"
if (-not (Test-Path -LiteralPath $post)) {
    throw "Missing installer script: $post"
}

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $post -InstallDir $InstallRoot
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "OPS Device Service installed."
Write-Host "  HTTPS health: https://127.0.0.1:9103/api/v1/health"
Write-Host ""
Write-Host "If the service stops working after a reboot, run repair-service.bat as Administrator."
