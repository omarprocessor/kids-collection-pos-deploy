# Generate + trust localhost TLS cert for OPS HTTPS (port 9103).
param(
    [Parameter(Mandatory = $true)]
    [string]$PythonExe,
    [string]$DataDir = "$env:ProgramData\OPSDeviceService"
)

$ErrorActionPreference = "Stop"
$certDir = Join-Path $DataDir "certs"
New-Item -ItemType Directory -Force -Path $DataDir, $certDir | Out-Null

$env:OPS_DEVICE_SERVICE_CONFIG = $DataDir
$installRoot = Split-Path (Split-Path $PythonExe -Parent) -Parent
if ($installRoot -and (Test-Path (Join-Path $installRoot "ops_device_service"))) {
    $env:PYTHONPATH = $installRoot
}
& $PythonExe -m ops_device_service.tls_setup $certDir | Out-Null

$crtPath = Join-Path $certDir "localhost.crt"
if (-not (Test-Path $crtPath)) {
    throw "TLS certificate was not created at $crtPath"
}

try {
    Import-Certificate -FilePath $crtPath -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
    Write-Host "Trusted OPS TLS certificate in Windows Root store."
} catch {
    Write-Warning "Could not import cert to Root store (run as Administrator): $_"
}

Write-Host "TLS ready: $crtPath"
