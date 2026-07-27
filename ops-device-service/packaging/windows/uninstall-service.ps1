# Remove OPS Device Service Windows Service (WinSW + legacy pywin32).
param(
    [Parameter(Mandatory = $true)]
    [string]$InstallRoot
)

$ErrorActionPreference = "Stop"
$python = Join-Path $InstallRoot "venv\Scripts\python.exe"
$svcName = "OpsDeviceService"
$winswExe = Join-Path $InstallRoot "OpsDeviceService.exe"

$svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
if ($svc) {
    if ($svc.Status -eq "Running") {
        if (Test-Path -LiteralPath $winswExe) {
            & $winswExe stop 2>$null
        }
        Stop-Service -Name $svcName -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    if (Test-Path -LiteralPath $winswExe) {
        & $winswExe uninstall 2>$null
    }
    if (Test-Path $python) {
        & $python -m ops_device_service remove 2>$null
    }
    sc.exe delete $svcName 2>$null | Out-Null
}

# Legacy autostart cleanup
$regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
if (Get-ItemProperty -Path $regPath -Name "OPS Device Service" -ErrorAction SilentlyContinue) {
    Remove-ItemProperty -Path $regPath -Name "OPS Device Service" -ErrorAction SilentlyContinue
}
$startupLnk = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup\OPS Device Service.lnk"
if (Test-Path $startupLnk) { Remove-Item $startupLnk -Force -ErrorAction SilentlyContinue }

Write-Host "Windows Service removed."
