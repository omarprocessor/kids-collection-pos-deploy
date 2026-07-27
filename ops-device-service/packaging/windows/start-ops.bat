@echo off
REM Start OPS Device Service (Windows Service)
net start OpsDeviceService 2>nul
if %errorlevel% equ 0 (
  echo OPS Device Service started.
) else (
  sc query OpsDeviceService >nul 2>&1
  if %errorlevel% equ 0 (
    echo Service already running or could not start. Check services.msc
  ) else (
    echo Service not installed. Run install.bat first.
  )
)
