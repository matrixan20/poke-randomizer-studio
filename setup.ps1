# PokeRandomizer Studio v2 Universal — Setup automatico (Windows)
# Ejecuta esto una sola vez despues de hacer `git clone`:
#   .\setup.ps1

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = $PSScriptRoot
$engineDir = Join-Path $root 'engine'
$uprDir = Join-Path $engineDir 'upr-fvx'
$toolsDir = Join-Path $engineDir 'tools'
$jobsDir = Join-Path $engineDir 'jobs'

New-Item -ItemType Directory -Force -Path $engineDir, $toolsDir, $jobsDir | Out-Null

Write-Host "`n[1/4] Instalando dependencias Node (npm install)..." -ForegroundColor Cyan
Push-Location $root
try {
  npm install
  if ($LASTEXITCODE -ne 0) { throw "npm install fallo." }

  # 2. Descargar UPR-FVX v1.6.4 (incluye Java 25 portable) si no existe
  $uprJar = Join-Path $uprDir 'UPR-FVX.jar'
  if (-not (Test-Path $uprJar)) {
    Write-Host "`n[2/4] Descargando Universal Pokemon Randomizer FVX v1.6.4 (Windows + Java 25 portable)..." -ForegroundColor Cyan
    $uprUrl = 'https://github.com/upr-fvx/universal-pokemon-randomizer-fvx/releases/download/vFVX1.6.4/UPR_FVX-v1_6_4-Windows.zip'
    $uprZip = Join-Path $engineDir 'upr-fvx-win.zip'
    Invoke-WebRequest -Uri $uprUrl -OutFile $uprZip -UseBasicParsing
    New-Item -ItemType Directory -Force -Path $uprDir | Out-Null
    Expand-Archive -Path $uprZip -DestinationPath $uprDir -Force
    Remove-Item $uprZip -Force -ErrorAction SilentlyContinue

    # Aplanar subcarpeta si el zip venia con carpeta raiz
    if (-not (Test-Path $uprJar)) {
      $nested = Get-ChildItem $uprDir -Directory | Select-Object -First 1
      if ($nested -and (Test-Path (Join-Path $nested.FullName 'UPR-FVX.jar'))) {
        Get-ChildItem $nested.FullName | Move-Item -Destination $uprDir -Force
        Remove-Item $nested.FullName -Recurse -Force
      }
    }
    Write-Host "    UPR-FVX listo en engine/upr-fvx/" -ForegroundColor Green
  } else {
    Write-Host "`n[2/4] UPR-FVX v1.6.4 ya instalado, omitiendo descarga." -ForegroundColor Green
  }

  # 3. Descargar xdelta3 v3.1.0 si no existe
  $xdeltaBin = Join-Path $toolsDir 'xdelta3.exe'
  if (-not (Test-Path $xdeltaBin)) {
    Write-Host "`n[3/4] Descargando xdelta3 v3.1.0 (parcheador .xdelta)..." -ForegroundColor Cyan
    $xdUrl = 'https://github.com/jmacd/xdelta-gpl/releases/download/v3.1.0/xdelta3-3.1.0-x86_64.exe.zip'
    $xdZip = Join-Path $engineDir 'xdelta3.zip'
    Invoke-WebRequest -Uri $xdUrl -OutFile $xdZip -UseBasicParsing
    Expand-Archive -Path $xdZip -DestinationPath $toolsDir -Force
    Remove-Item $xdZip -Force -ErrorAction SilentlyContinue
    $exe = Get-ChildItem $toolsDir -Filter 'xdelta3*.exe' | Select-Object -First 1
    if ($exe -and $exe.Name -ne 'xdelta3.exe') {
      Move-Item $exe.FullName $xdeltaBin -Force
    }
    Write-Host "    xdelta3 listo en engine/tools/xdelta3.exe" -ForegroundColor Green
  } else {
    Write-Host "`n[3/4] xdelta3 ya instalado, omitiendo descarga." -ForegroundColor Green
  }

  # 4. Compilar y ejecutar tests del motor
  Write-Host "`n[4/4] Compilando UI y ejecutando pruebas (npm run build + test:engine)..." -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build fallo." }
  npm run test:engine
  if ($LASTEXITCODE -ne 0) { throw "npm run test:engine fallo." }

  # 5. Crear acceso directo en Escritorio y Menu Inicio con icono personalizado
  $shortcutScript = Join-Path $root 'scripts\create-shortcut.ps1'
  if (Test-Path $shortcutScript) {
    Write-Host "`n[5/5] Creando acceso directo con icono en el Escritorio y Menu Inicio..." -ForegroundColor Cyan
    & $shortcutScript
  }

  Write-Host "`n================================================================" -ForegroundColor Green
  Write-Host "  PokeRandomizer Studio v2.5 LISTO!" -ForegroundColor Green
  Write-Host "  Abre el icono 'PokeRandomizer Studio' en tu Escritorio (o Iniciar_PokeRandomizer.bat)" -ForegroundColor Green
  Write-Host "================================================================`n" -ForegroundColor Green
} finally {
  Pop-Location
}
