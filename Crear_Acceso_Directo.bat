@echo off
title PokeRandomizer Studio v2.5 — Acceso Directo
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-shortcut.ps1"
echo.
echo Listo! Ya tienes el icono "PokeRandomizer Studio" en tu Escritorio y Menu Inicio.
pause
