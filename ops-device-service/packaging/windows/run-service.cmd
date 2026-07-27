@echo off
REM Manual fallback launcher if the Windows Service needs a console start.
cd /d "%~dp0"
set "PYTHONPATH=%~dp0"
set "OPS_DEVICE_SERVICE_CONFIG=%ProgramData%\OPSDeviceService"
"%~dp0venv\Scripts\python.exe" -m ops_device_service
