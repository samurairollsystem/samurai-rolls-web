@echo off
rem Doble clic para subir los cambios a GitHub.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0subir-cambios.ps1"
echo.
pause
