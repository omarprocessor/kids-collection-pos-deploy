# Quick repair when OPS does not start after reboot (run as Administrator).
param(
    [string]$InstallRoot = ''
)

$ErrorActionPreference = "Stop"

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run repair-service.ps1 as Administrator"
}

if (-not $InstallRoot) {
    $marker = Join-Path $env:ProgramData 'OPSDeviceService\install-root.txt'
    if (Test-Path -LiteralPath $marker) {
        $InstallRoot = (Get-Content -LiteralPath $marker -Raw).Trim()
    }
}
if (-not $InstallRoot) {
    $InstallRoot = Join-Path $env:ProgramFiles 'OPS Device Service'
}
if (-not $InstallRoot) {
    $InstallRoot = $PSScriptRoot
}

if (-not (Test-Path -LiteralPath $InstallRoot)) {
    throw "Install root not found: $InstallRoot"
}

$InstallRoot = (Resolve-Path -LiteralPath $InstallRoot).Path
$installService = Join-Path $InstallRoot "install-service.ps1"
if (-not (Test-Path -LiteralPath $installService)) {
    throw "install-service.ps1 missing under $InstallRoot - re-run the OPS setup.exe installer"
}

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installService -InstallRoot $InstallRoot
