@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title LitematicaBuilder - Iniciador

cd /d "%~dp0"

echo ========================================================
echo   LitematicaBuilder - Guia 3D por capas para Minecraft
echo ========================================================
echo.

REM 1. Verificar si Node.js esta instalado
where node >nul 2>nul
if errorlevel 1 (
    if exist "C:\Program Files\nodejs\node.exe" (
        set "PATH=%PATH%;C:\Program Files\nodejs"
    )
)

where node >nul 2>nul
if errorlevel 1 (
    echo [!] Node.js no esta instalado en esta PC.
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [X] No se encontro winget para instalar Node.js automaticamente.
        echo     Abriendo la pagina oficial de Node.js para que instales la version LTS...
        start "" "https://nodejs.org/"
        echo.
        echo Despues de instalar Node.js, volve a ejecutar este archivo.
        pause
        exit /b 1
    )

    echo [*] Instalando Node.js LTS automaticamente con winget...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [X] No se pudo completar la instalacion de Node.js.
        echo     Descargalo manualmente desde https://nodejs.org/ y volve a intentar.
        pause
        exit /b 1
    )

    set "PATH=%PATH%;C:\Program Files\nodejs"
    where node >nul 2>nul
    if errorlevel 1 (
        echo [!] Node.js se instalo correctamente, pero necesitas cerrar esta ventana
        echo     y volver a abrir Iniciar_LitematicaBuilder.bat para refrescar el sistema.
        pause
        exit /b 0
    )
)

for /f "delims=" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js detectado: !NODE_VER!

REM 2. Descargar dependencias si faltan
if not exist "node_modules\vite" (
    echo.
    echo [*] Descargando e instalando dependencias necesarias ^(solo la primera vez^)...
    call npm.cmd install
    if errorlevel 1 (
        echo.
        echo [X] Ocurrio un error al instalar las dependencias.
        echo     Verifica tu conexion a internet y volve a intentar.
        pause
        exit /b 1
    )
    echo [OK] Dependencias instaladas correctamente.
) else (
    echo [OK] Dependencias ya instaladas.
)

REM 3. Iniciar la web app y abrir el navegador automaticamente
echo.
echo [*] Iniciando LitematicaBuilder...
echo     El navegador se abrira automaticamente.
echo     Podes cerrar esta ventana cuando termines de usar la app.
echo.

call npm.cmd run dev -- --open
if errorlevel 1 (
    echo.
    echo [X] El servidor se detuvo con un error.
    pause
    exit /b 1
)

endlocal
