@echo off
chcp 65001 >nul
set "APP_HTML=%~dp0app\index.html"
set "EDGE1=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "EDGE2=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

where python >nul 2>nul
if %errorlevel% equ 0 (
    start "" pythonw "%~dp0main.py"
    exit /b 0
)

if exist "%EDGE1%" (
    start "" "%EDGE1%" --app="file:///%APP_HTML:\=/%" --window-size=1320,860
    exit /b 0
)
if exist "%EDGE2%" (
    start "" "%EDGE2%" --app="file:///%APP_HTML:\=/%" --window-size=1320,860
    exit /b 0
)

start "" "%APP_HTML%"
