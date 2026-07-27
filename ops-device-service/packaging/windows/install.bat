@echo off
setlocal
cd /d "%~dp0"

if not exist "%~dp0install.ps1" (
  echo.
  echo ERROR: install.ps1 was not found next to this file.
  echo.
  echo You are probably running install.bat from inside WinRAR/7-Zip.
  echo That only extracts this .bat - PowerShell cannot find install.ps1.
  echo.
  echo Fix:
  echo   1. Prefer ops-device-service-*-setup.exe from the POS download page, OR
  echo   2. Extract the FULL zip to a folder ^(e.g. Desktop\ops-device-service^),
  echo      then right-click install.bat -^> Run as administrator.
  echo.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 (
  echo.
  echo INSTALLATION FAILED
  echo Log: %ProgramData%\OPSDeviceService\install.log
)
pause
