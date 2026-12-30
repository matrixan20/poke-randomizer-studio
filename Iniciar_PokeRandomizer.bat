@echo off
title PokeRandomizer Studio v2 Universal (Gen 1-7)
cd /d "%~dp0"
if not exist "node_modules" (
  echo Primera ejecucion detectada. Ejecutando setup.ps1...
  powershell -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
)
echo Iniciando PokeRandomizer Studio v2 Universal (Gen 1-7: GB/GBC/GBA/NDS/3DS)...
start "" "http://localhost:4173"
npx tsx server/index.ts
pause
