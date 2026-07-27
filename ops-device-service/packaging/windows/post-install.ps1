# Post-install for Inno Setup + portable zip / SFX (venv, TLS, Windows Service).
# Always publishes to Program Files so the Windows Service is not bound to a
# 7-Zip SFX temp folder (LocalSystem cannot start services from %TEMP%).
param(
    [string]$InstallDir = $PSScriptRoot,
    [string]$InstallRoot = ''
)

$ErrorActionPreference = 'Stop'
if ($InstallRoot) { $InstallDir = $InstallRoot }

$LogDir = Join-Path $env:ProgramData 'OPSDeviceService'
$LogFile = Join-Path $LogDir 'install.log'
$PermanentRoot = Join-Path $env:ProgramFiles 'OPS Device Service'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Write-Log($msg) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg"
    Add-Content -Path $LogFile -Value $line
    Write-Host $msg
}

function Publish-OpsToProgramFiles {
    param(
        [Parameter(Mandatory = $true)][string]$SourceDir,
        [Parameter(Mandatory = $true)][string]$TargetDir
    )

    $source = (Resolve-Path -LiteralPath $SourceDir).Path
    New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
    $target = (Resolve-Path -LiteralPath $TargetDir).Path

    if ($source.TrimEnd('\') -ieq $target.TrimEnd('\')) {
        return $target
    }

    Write-Log "Publishing OPS files to permanent location:"
    Write-Log "  from: $source"
    Write-Log "  to:   $target"

    Get-ChildItem -LiteralPath $source -Force | ForEach-Object {
        if ($_.Name -ieq 'venv') { return }
        $dest = Join-Path $target $_.Name
        Copy-Item -LiteralPath $_.FullName -Destination $dest -Recurse -Force
    }

    return $target
}

. (Join-Path $PSScriptRoot 'python-bootstrap.ps1')

try {
    $InstallDir = (Resolve-Path -LiteralPath $InstallDir).Path
    Write-Log "OPS Device Service post-install source: $InstallDir"

    # Critical for SFX: temp extract dirs are deleted after setup.exe exits, and
    # LocalSystem cannot execute service binaries from a user %TEMP% folder.
    $InstallDir = Publish-OpsToProgramFiles -SourceDir $InstallDir -TargetDir $PermanentRoot
    Write-Log "OPS Device Service install root: $InstallDir"

    $stopLegacy = Join-Path $InstallDir 'stop-legacy-ops.ps1'
    if (Test-Path -LiteralPath $stopLegacy) {
        Write-Log 'Stopping any previous OPS instance...'
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $stopLegacy -InstallRoot $InstallDir
    }

    $venvPython = Join-Path $InstallDir 'venv\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $venvPython)) {
        Write-Log 'Creating Python virtualenv...'
        $venv = New-OpsVirtualEnv -InstallDir $InstallDir
        $venvPython = $venv.VenvPython
        $boot = $venv.Bootstrap
        if ($boot.Mode -eq 'launcher') {
            Write-Log "Bootstrap Python: $($boot.Exe) -3"
        } else {
            Write-Log "Bootstrap Python: $($boot.Exe)"
        }
    }

    $env:PYTHONPATH = $InstallDir
    Write-Log "Using Python: $venvPython"
    $pipArgs = @(
        '-m', 'pip', 'install',
        '--no-warn-script-location',
        '--disable-pip-version-check',
        '-r', (Join-Path $InstallDir 'requirements.txt')
    )
    Write-Log "Running: $venvPython $($pipArgs -join ' ')"
    & $venvPython @pipArgs
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
        throw "pip install failed (exit code $LASTEXITCODE)"
    }

    # Ensure pythonservice.exe is registered for this venv (needed by Windows Service host)
    $pywinPost = Join-Path $InstallDir 'venv\Scripts\pywin32_postinstall.py'
    if (Test-Path -LiteralPath $pywinPost) {
        Write-Log 'Running pywin32_postinstall...'
        & $venvPython $pywinPost -install | Out-Host
    }

    $installService = Join-Path $InstallDir 'install-service.ps1'
    if (-not (Test-Path -LiteralPath $installService)) {
        throw "install-service.ps1 not found in $InstallDir"
    }

    Write-Log 'Registering Windows Service (auto-start at boot)...'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installService -InstallRoot $InstallDir
    if ($LASTEXITCODE -ne 0) { throw "Service registration failed (exit $LASTEXITCODE)" }

    Start-Sleep -Seconds 3
    try {
        $health = Invoke-RestMethod -Uri 'https://127.0.0.1:9103/api/v1/health' -SkipCertificateCheck -TimeoutSec 8
        Write-Log "Health check OK (HTTPS): v$($health.version)"
    } catch {
        try {
            $health = Invoke-RestMethod -Uri 'http://127.0.0.1:9102/api/v1/health' -TimeoutSec 8
            Write-Log "Health check OK (HTTP): v$($health.version)"
        } catch {
            Write-Log "Health check pending (service may still be starting): $_"
        }
    }

    Write-Log "Installation finished. Files: $InstallDir"
    Write-Log 'OPS auto-starts after reboot via Windows Service.'
    exit 0
} catch {
    Write-Log "ERROR: $_"
    Write-Host "INSTALLATION FAILED"
    Write-Host "Log: $LogFile"
    exit 1
}
