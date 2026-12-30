@echo off
title PokeRandomizer Studio v2.5 — Servidor Central Multijugador (Gen 1-7)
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
  powershell -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
  if errorlevel 1 (
    echo.
    echo La instalacion fallo. Revisa el mensaje de error arriba.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Compilando interfaz web...
  call npm run build
)

echo Iniciando PokeRandomizer Studio v2.5 (Gen 1-7: GB/GBC/GBA/NDS/3DS)...
start /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:4173"
npx tsx server/index.ts
pause
