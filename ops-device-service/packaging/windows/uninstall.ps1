# Uninstall OPS Device Service (Windows Service + files).
param([string]$InstallRoot = '')

$ErrorActionPreference = "Stop"
$scriptDir = $PSScriptRoot

if (-not $InstallRoot) {
    $marker = Join-Path $env:ProgramData 'OPSDeviceService\install-root.txt'
    if (Test-Path -LiteralPath $marker) {
        $InstallRoot = (Get-Content -LiteralPath $marker -Raw).Trim()
    }
}
if (-not $InstallRoot) {
    $candidate = Join-Path $env:ProgramFiles 'OPS Device Service'
    if (Test-Path -LiteralPath $candidate) { $InstallRoot = $candidate }
}
if (-not $InstallRoot) {
    $InstallRoot = $scriptDir
}

$uninstallSvc = Join-Path $scriptDir "uninstall-service.ps1"
if (-not (Test-Path -LiteralPath $uninstallSvc)) {
    $uninstallSvc = Join-Path $InstallRoot "uninstall-service.ps1"
}
if (Test-Path -LiteralPath $uninstallSvc) {
    & $uninstallSvc -InstallRoot $InstallRoot
}

if ($InstallRoot -and (Test-Path -LiteralPath $InstallRoot)) {
    Remove-Item -Recurse -Force $InstallRoot -ErrorAction SilentlyContinue
}
Write-Host "OPS Device Service uninstalled."
