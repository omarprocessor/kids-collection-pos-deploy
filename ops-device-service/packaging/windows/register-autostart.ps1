# Legacy name kept for older installers - registers Windows Service.
param(
    [string]$InstallRoot = '',
    [string]$InstallDir = ''
)

if (-not $InstallRoot) { $InstallRoot = $InstallDir }
if (-not $InstallRoot) { $InstallRoot = $PSScriptRoot }

$installService = Join-Path $PSScriptRoot 'install-service.ps1'
& $installService -InstallRoot $InstallRoot
