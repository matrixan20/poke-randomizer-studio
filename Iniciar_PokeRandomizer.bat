@echo off
title PokeRandomizer Studio v2.5
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo ====================================================================
  echo   ERROR: Node.js no esta instalado en este PC.
  echo   Descargalo gratis (version LTS) en: https://nodejs.org
  echo   Luego vuelve a hacer doble clic en Iniciar_PokeRandomizer.bat
  echo ====================================================================
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Primera ejecucion detectada. Ejecutando instalacion automatica (setup.ps1)...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
  if errorlevel 1 (
    echo.
    echo La instalacion fallo. Revisa el mensaje de error arriba.
    pause
    exit /b 1
  )
)

wscript //B "%~dp0scripts\launch-silent.vbs"
