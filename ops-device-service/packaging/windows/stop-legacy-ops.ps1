# Stop old OPS user-mode launchers and free install-dir files before service install.
param(
    [string]$InstallRoot = $PSScriptRoot
)

$ErrorActionPreference = 'SilentlyContinue'

$svcName = 'OpsDeviceService'
$svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -eq 'Running') {
    Stop-Service -Name $svcName -Force
    Start-Sleep -Seconds 2
}

Get-CimInstance Win32_Process |
    Where-Object { $_.Name -in @('python.exe', 'pythonw.exe', 'pythonservice.exe') -and $_.CommandLine -match 'ops_device_service' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

$task = Get-ScheduledTask -TaskName 'OPS Device Service' -ErrorAction SilentlyContinue
if ($task) { Unregister-ScheduledTask -TaskName 'OPS Device Service' -Confirm:$false }

$regPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if (Get-ItemProperty -Path $regPath -Name 'OPS Device Service' -ErrorAction SilentlyContinue) {
    Remove-ItemProperty -Path $regPath -Name 'OPS Device Service'
}

$startupLnk = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup\OPS Device Service.lnk'
if (Test-Path $startupLnk) { Remove-Item $startupLnk -Force }

foreach ($name in @('launch-ops.cmd', 'launch-ops-hidden.vbs')) {
    $path = Join-Path $InstallRoot $name
    if (-not (Test-Path $path)) { continue }
    for ($i = 0; $i -lt 6; $i++) {
        try {
            Remove-Item $path -Force -ErrorAction Stop
            break
        } catch {
            Start-Sleep -Seconds 2
        }
    }
}

Start-Sleep -Seconds 1
