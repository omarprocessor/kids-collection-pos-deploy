# Find a system Python 3 and create the OPS virtualenv.
function Find-OpsBootstrapPython {
    $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pyLauncher) {
        return @{ Mode = 'launcher'; Exe = $pyLauncher.Source }
    }

    foreach ($name in @('python3', 'python')) {
        $cmds = Get-Command $name -ErrorAction SilentlyContinue
        foreach ($cmd in $cmds) {
            if ($cmd.Source -match 'WindowsApps') { continue }
            return @{ Mode = 'exe'; Exe = $cmd.Source }
        }
    }

    $roots = @(
        $env:LOCALAPPDATA,
        $env:ProgramFiles,
        ${env:ProgramFiles(x86)},
        'C:\'
    ) | Where-Object { $_ }

    foreach ($root in $roots) {
        $glob = Join-Path $root 'Python*\python.exe'
        $match = Get-ChildItem -Path $glob -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($match) {
            return @{ Mode = 'exe'; Exe = $match.FullName }
        }
    }

    foreach ($ver in @('3.14', '3.13', '3.12', '3.11', '3.10')) {
        $reg = "HKLM:\SOFTWARE\Python\PythonCore\$ver\InstallPath"
        $installPath = (Get-ItemProperty -Path $reg -ErrorAction SilentlyContinue).'(default)'
        if ($installPath) {
            $exe = Join-Path $installPath 'python.exe'
            if (Test-Path -LiteralPath $exe) {
                return @{ Mode = 'exe'; Exe = $exe }
            }
        }
    }

    $storePython = Get-Command python.exe -ErrorAction SilentlyContinue |
        Where-Object { $_.Source -match 'WindowsApps' } |
        Select-Object -First 1
    if ($storePython) {
        return @{ Mode = 'exe'; Exe = $storePython.Source }
    }

    throw @"
Python 3 not found.

Install Python 3 from https://www.python.org/downloads/
During setup, check "Add python.exe to PATH".
Then re-run install.bat as Administrator.
"@
}

function New-OpsVirtualEnv {
    param(
        [Parameter(Mandatory = $true)]
        [string]$InstallDir
    )

    $venvPath = Join-Path $InstallDir 'venv'
    $bootstrap = Find-OpsBootstrapPython

    if ($bootstrap.Mode -eq 'launcher') {
        & $bootstrap.Exe -3 -m venv $venvPath
    } else {
        & $bootstrap.Exe -m venv $venvPath
    }

    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
        throw "python -m venv failed (exit code $LASTEXITCODE)"
    }

    $venvPython = Join-Path $venvPath 'Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $venvPython)) {
        throw "Virtualenv was not created at $venvPython"
    }

    return @{
        Bootstrap = $bootstrap
        VenvPython = $venvPython
    }
}
