@echo off
rem easyDesign one-click launcher (Windows). Chinese UI logic lives in start.ps1 (UTF-8 BOM).
cd /d "%~dp0"
where pwsh >nul 2>nul
if %errorlevel%==0 (
    pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
)
exit /b %errorlevel%
