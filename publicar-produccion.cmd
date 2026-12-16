@echo off
rem Doble clic para ejecutar publicar-produccion.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0publicar-produccion.ps1"
echo.
pause
