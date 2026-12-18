@echo off
chcp 65001 >nul
title Compilador - English Master Academy (A1 a A2)
echo ============================================================
echo   ENGLISH MASTER ACADEMY (A1 - A2) - COMPILADOR WINDOWS EXE
echo ============================================================
echo.

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] No se encontro Python instalado en este equipo.
    echo Descargalo gratis en https://www.python.org/downloads/
    echo (Marca la casilla "Add Python to PATH" al instalar)
    echo.
    echo Alternativa sin instalar Python: sube esta carpeta a GitHub
    echo y GitHub Actions compilara el .exe y el instalador automaticamente.
    pause
    exit /b 1
)

echo [1/3] Instalando/actualizando PyInstaller...
python -m pip install --upgrade pip pyinstaller
if %errorlevel% neq 0 (
    echo [ERROR] No se pudo instalar PyInstaller. Revisa tu conexion a internet.
    pause
    exit /b 1
)

echo.
echo [2/3] Compilando EnglishMaster_A1_A2.exe...
python -m PyInstaller --noconfirm --clean --onefile --windowed ^
    --name "EnglishMaster_A1_A2" ^
    --icon "assets\icon.ico" ^
    --add-data "app;app" ^
    main.py

if %errorlevel% neq 0 (
    echo [ERROR] Ocurrio un problema durante la compilacion.
    pause
    exit /b 1
)

echo.
echo [3/3] Listo!
echo Tu archivo ejecutable fue creado en:
echo    %cd%\dist\EnglishMaster_A1_A2.exe
echo.
explorer "%cd%\dist"
pause
