@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "repair-service.ps1"
pause
