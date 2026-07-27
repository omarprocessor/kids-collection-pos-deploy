# Install OPS Device Service as a Windows Service via WinSW (auto-start at boot).
# WinSW hosts python -m ops_device_service so SCM timeouts from pythonservice.exe are avoided.
param(
    [Parameter(Mandatory = $true)]
    [string]$InstallRoot
)

$ErrorActionPreference = "Stop"
$python = Join-Path $InstallRoot "venv\Scripts\python.exe"
$svcName = "OpsDeviceService"
$dataDir = "$env:ProgramData\OPSDeviceService"
$svcKey = "HKLM:\SYSTEM\CurrentControlSet\Services\$svcName"
$winswExe = Join-Path $InstallRoot "OpsDeviceService.exe"
$winswXml = Join-Path $InstallRoot "OpsDeviceService.xml"

if (-not (Test-Path $python)) {
    throw "Python not found at $python - run install.ps1 first"
}

$normalized = [System.IO.Path]::GetFullPath($InstallRoot)
if ($normalized -match '(?i)\\Temp\\|\\7zS[0-9A-F]+\.tmp') {
    throw "InstallRoot must not be a temp folder ($InstallRoot). Re-run the installer so files are published under Program Files."
}

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
Set-Content -Path (Join-Path $dataDir "install-root.txt") -Value $InstallRoot -Encoding UTF8

# TLS + system trust before service starts
$setupTls = Join-Path $InstallRoot "packaging\scripts\setup-tls.ps1"
if (-not (Test-Path $setupTls)) {
    $setupTls = Join-Path $InstallRoot "packaging\setup-tls.ps1"
}
& $setupTls -PythonExe $python -DataDir $dataDir

$env:PYTHONPATH = $InstallRoot
$env:OPS_DEVICE_SERVICE_CONFIG = $dataDir

$stopLegacy = Join-Path $InstallRoot "stop-legacy-ops.ps1"
if (Test-Path $stopLegacy) {
    & $stopLegacy -InstallRoot $InstallRoot
}

# Remove legacy user-level autostart (registry + Startup shortcut)
$regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
if (Get-ItemProperty -Path $regPath -Name "OPS Device Service" -ErrorAction SilentlyContinue) {
    Remove-ItemProperty -Path $regPath -Name "OPS Device Service" -ErrorAction SilentlyContinue
}
$startupLnk = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup\OPS Device Service.lnk"
if (Test-Path $startupLnk) { Remove-Item $startupLnk -Force -ErrorAction SilentlyContinue }

# Prefer shipped WinSW binary (x64 first, then x86)
$winswSrc = $null
foreach ($candidate in @(
        (Join-Path $InstallRoot "WinSW-x64.exe"),
        (Join-Path $InstallRoot "vendor\WinSW-x64.exe"),
        (Join-Path $InstallRoot "WinSW-x86.exe"),
        (Join-Path $InstallRoot "vendor\WinSW-x86.exe"),
        (Join-Path $PSScriptRoot "vendor\WinSW-x64.exe"),
        (Join-Path $PSScriptRoot "vendor\WinSW-x86.exe")
    )) {
    if (Test-Path -LiteralPath $candidate) {
        $winswSrc = $candidate
        break
    }
}
if (-not $winswSrc) {
    throw "WinSW binary missing (WinSW-x64.exe). Rebuild OPS installers."
}

Copy-Item -LiteralPath $winswSrc -Destination $winswExe -Force

# Stop/remove any previous service (WinSW or legacy pywin32)
$existing = Get-Service -Name $svcName -ErrorAction SilentlyContinue
if ($existing) {
    if ($existing.Status -eq "Running") {
        if (Test-Path -LiteralPath $winswExe) {
            & $winswExe stop 2>$null
        }
        Stop-Service -Name $svcName -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    if (Test-Path -LiteralPath $winswExe) {
        & $winswExe uninstall 2>$null
    }
    # Legacy pywin32 removal
    & $python -m ops_device_service remove 2>$null
    Start-Sleep -Seconds 1
    sc.exe delete $svcName 2>$null | Out-Null
    Start-Sleep -Seconds 1
}

# WinSW config (XML must share basename with the exe)
$xml = @"
<service>
  <id>$svcName</id>
  <name>OPS Device Service</name>
  <description>Local HTTPS device service for POS printers and peripherals (ports 9102/9103)</description>
  <executable>$InstallRoot\venv\Scripts\python.exe</executable>
  <arguments>-m ops_device_service</arguments>
  <workingdirectory>$InstallRoot</workingdirectory>
  <env name="PYTHONPATH" value="$InstallRoot" />
  <env name="OPS_DEVICE_SERVICE_CONFIG" value="$dataDir" />
  <env name="OPS_DEVICE_SERVICE_HOST" value="127.0.0.1" />
  <env name="OPS_DEVICE_SERVICE_PORT" value="9102" />
  <env name="OPS_DEVICE_SERVICE_TLS_PORT" value="9103" />
  <logpath>$dataDir\logs</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>2048</sizeThreshold>
    <keepFiles>5</keepFiles>
  </log>
  <onfailure action="restart" delay="5 sec"/>
  <onfailure action="restart" delay="10 sec"/>
  <onfailure action="restart" delay="30 sec"/>
  <resetfailure>1 hour</resetfailure>
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <stoptimeout>20 sec</stoptimeout>
</service>
"@
New-Item -ItemType Directory -Force -Path (Join-Path $dataDir "logs") | Out-Null
Set-Content -Path $winswXml -Value $xml -Encoding Ascii

Write-Host "Registering Windows Service via WinSW: $svcName"
& $winswExe install
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    throw "WinSW install failed (exit $LASTEXITCODE)"
}
Start-Sleep -Seconds 1

if (-not (Test-Path $svcKey)) {
    throw "Service registry key missing after install: $svcKey"
}

Set-Service -Name $svcName -StartupType Automatic -ErrorAction Stop
sc.exe config $svcName start= delayed-auto | Out-Null
sc.exe failure $svcName reset= 86400 actions= restart/60000/restart/60000/restart/60000 | Out-Null

Write-Host "Starting $svcName ..."
try {
    & $winswExe start
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
        throw "WinSW start exited $LASTEXITCODE"
    }
    # Confirm SCM agrees
    $deadline = (Get-Date).AddSeconds(45)
    do {
        Start-Sleep -Seconds 2
        $svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
    } while ($svc -and $svc.Status -ne "Running" -and (Get-Date) -lt $deadline)

    if (-not $svc -or $svc.Status -ne "Running") {
        throw "Service did not reach Running state (status=$($svc.Status))"
    }
} catch {
    Write-Host ""
    Write-Host "ERROR: could not start $svcName"
    Write-Host "--- sc queryex ---"
    & sc.exe queryex $svcName
    Write-Host "--- WinSW logs ---"
    Get-ChildItem (Join-Path $dataDir "logs") -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Host ("---- {0} ----" -f $_.Name)
        Get-Content $_.FullName -Tail 40 -ErrorAction SilentlyContinue
    }
    Write-Host "--- recent Service Control Manager errors ---"
    Get-WinEvent -FilterHashtable @{
        LogName = 'System'
        ProviderName = 'Service Control Manager'
        StartTime = (Get-Date).AddMinutes(-10)
    } -MaxEvents 8 -ErrorAction SilentlyContinue |
        ForEach-Object { Write-Host ("[{0}] {1}" -f $_.TimeCreated, $_.Message) }
    throw
}

$health = $null
for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 2
    try {
        $health = Invoke-RestMethod -Uri "https://127.0.0.1:9103/api/v1/health" -SkipCertificateCheck -TimeoutSec 5
        if ($health.ok) { break }
    } catch {
        try {
            $health = Invoke-RestMethod -Uri "http://127.0.0.1:9102/api/v1/health" -TimeoutSec 5
            if ($health.ok) { break }
        } catch {
            if ($i -eq 14) { throw "OPS health check failed on ports 9102/9103: $_" }
        }
    }
}

Write-Host "OPS Device Service installed - auto-starts after reboot."
Write-Host "  Install: $InstallRoot"
Write-Host "  HTTPS: https://127.0.0.1:9103/api/v1/health"
Write-Host "  Manage: services.msc  or  sc query $svcName"
