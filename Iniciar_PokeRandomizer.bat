@echo off
title PokeRandomizer Studio v2.6
cd /d "%~dp0"

set "HAS_NODE=0"
if exist "%~dp0engine\node\node.exe" set "HAS_NODE=1"
where node >nul 2>nul
if not errorlevel 1 set "HAS_NODE=1"

set "NEEDS_SETUP=0"
if "%HAS_NODE%"=="0" set "NEEDS_SETUP=1"
if not exist "%~dp0dist\index.html" set "NEEDS_SETUP=1"
if not exist "%~dp0dist-server\server.mjs" (
  if not exist "%~dp0node_modules" set "NEEDS_SETUP=1"
)
if not exist "%~dp0engine\upr-fvx\UPR-FVX.jar" set "NEEDS_SETUP=1"

if "%NEEDS_SETUP%"=="1" (
  echo.
  echo ====================================================================
  echo   Primera ejecucion detectada — preparando entorno portable...
  echo   (Sin instalar nada en Windows; todo queda dentro de esta carpeta)
  echo ====================================================================
  echo.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
  if errorlevel 1 (
    echo.
    echo La preparacion inicial fallo. Revisa el mensaje de error arriba.
    pause
    exit /b 1
  )
)

wscript //B "%~dp0scripts\launch-silent.vbs"
