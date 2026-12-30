# PokeRandomizer Studio v2.6 — Setup automatico Cero-Instalacion (Windows)
# No requiere tener Node.js, Java ni Python instalados previamente:
# descarga versiones portables oficiales dentro de engine/ sin pedir permisos de admin.

param(
  [switch]$ForcePortableRuntimes
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = $PSScriptRoot
$engineDir = Join-Path $root 'engine'
$nodeDir = Join-Path $engineDir 'node'
$pythonDir = Join-Path $engineDir 'python'
$uprDir = Join-Path $engineDir 'upr-fvx'
$swshDir = Join-Path $engineDir 'swsh-engine'
$toolsDir = Join-Path $engineDir 'tools'
$jobsDir = Join-Path $engineDir 'jobs'

New-Item -ItemType Directory -Force -Path $engineDir, $toolsDir, $jobsDir | Out-Null

# 1. Node.js portable (si el PC no tiene Node instalado o si se pide modo portable completo)
$portableNodeExe = Join-Path $nodeDir 'node.exe'
$systemNode = Get-Command node -ErrorAction SilentlyContinue
if ($ForcePortableRuntimes -or (-not (Test-Path $portableNodeExe) -and -not $systemNode)) {
  if (-not (Test-Path $portableNodeExe)) {
    Write-Host "`n[1/6] Descargando Node.js v22.15.0 portable oficial (sin instalador)..." -ForegroundColor Cyan
    $nodeVer = 'v22.15.0'
    $nodeZip = Join-Path $engineDir 'node-portable.zip'
    $nodeUrl = "https://nodejs.org/dist/$nodeVer/node-$nodeVer-win-x64.zip"
    Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeZip -UseBasicParsing
    $extractTmp = Join-Path $engineDir 'node_extract_tmp'
    if (Test-Path $extractTmp) { Remove-Item $extractTmp -Recurse -Force }
    Expand-Archive -Path $nodeZip -DestinationPath $extractTmp -Force
    Remove-Item $nodeZip -Force -ErrorAction SilentlyContinue
    $inner = Get-ChildItem $extractTmp -Directory | Select-Object -First 1
    if (Test-Path $nodeDir) { Remove-Item $nodeDir -Recurse -Force }
    Move-Item $inner.FullName $nodeDir -Force
    Remove-Item $extractTmp -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "    Node.js portable listo en engine/node/node.exe" -ForegroundColor Green
  } else {
    Write-Host "`n[1/6] Node.js portable ya presente en engine/node/." -ForegroundColor Green
  }
} else {
  Write-Host "`n[1/6] Node.js detectado ($(if (Test-Path $portableNodeExe) { 'portable' } else { $systemNode.Source }))." -ForegroundColor Green
}

if (Test-Path $portableNodeExe) {
  $env:PATH = "$nodeDir;$env:PATH"
}

# 2. Python 3 portable embeddable (para el cache inicial del motor Switch Gen 8)
$portablePyExe = Join-Path $pythonDir 'python.exe'
$systemPy = Get-Command python -ErrorAction SilentlyContinue
if ($ForcePortableRuntimes -or (-not (Test-Path $portablePyExe) -and -not $systemPy)) {
  if (-not (Test-Path $portablePyExe)) {
    Write-Host "`n[2/6] Descargando Python 3.13.3 portable embeddable (~11 MB, para motor Switch Gen 8)..." -ForegroundColor Cyan
    $pyZip = Join-Path $engineDir 'python-embed.zip'
    $pyUrl = 'https://www.python.org/ftp/python/3.13.3/python-3.13.3-embed-amd64.zip'
    Invoke-WebRequest -Uri $pyUrl -OutFile $pyZip -UseBasicParsing
    New-Item -ItemType Directory -Force -Path $pythonDir | Out-Null
    Expand-Archive -Path $pyZip -DestinationPath $pythonDir -Force
    Remove-Item $pyZip -Force -ErrorAction SilentlyContinue
    Write-Host "    Python 3 portable listo en engine/python/python.exe" -ForegroundColor Green
  } else {
    Write-Host "`n[2/6] Python 3 portable ya presente en engine/python/." -ForegroundColor Green
  }
} else {
  Write-Host "`n[2/6] Python 3 detectado ($(if (Test-Path $portablePyExe) { 'portable' } else { $systemPy.Source }))." -ForegroundColor Green
}

Push-Location $root
try {
  # 3. Compilar UI + Servidor standalone solo si no vienen ya precompilados
  $distHtml = Join-Path $root 'dist\index.html'
  $distServer = Join-Path $root 'dist-server\server.mjs'
  if (-not (Test-Path $distHtml) -or -not (Test-Path $distServer)) {
    Write-Host "`n[3/6] Instalando dependencias de compilacion (npm install) y compilando app..." -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install fallo." }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build fallo." }
    npm run test:engine
    if ($LASTEXITCODE -ne 0) { throw "npm run test:engine fallo." }
  } else {
    Write-Host "`n[3/6] Interfaz (dist/) y servidor standalone (dist-server/server.mjs) ya compilados (sin npm install)." -ForegroundColor Green
  }

  # 4. Descargar UPR-FVX v1.6.4 (incluye Java 25 portable) si no existe
  $uprJar = Join-Path $uprDir 'UPR-FVX.jar'
  if (-not (Test-Path $uprJar)) {
    Write-Host "`n[4/6] Descargando Universal Pokemon Randomizer FVX v1.6.4 (Windows + Java 25 portable)..." -ForegroundColor Cyan
    $uprUrl = 'https://github.com/upr-fvx/universal-pokemon-randomizer-fvx/releases/download/vFVX1.6.4/UPR_FVX-v1_6_4-Windows.zip'
    $uprZip = Join-Path $engineDir 'upr-fvx-win.zip'
    Invoke-WebRequest -Uri $uprUrl -OutFile $uprZip -UseBasicParsing
    New-Item -ItemType Directory -Force -Path $uprDir | Out-Null
    Expand-Archive -Path $uprZip -DestinationPath $uprDir -Force
    Remove-Item $uprZip -Force -ErrorAction SilentlyContinue

    if (-not (Test-Path $uprJar)) {
      $nested = Get-ChildItem $uprDir -Directory | Select-Object -First 1
      if ($nested -and (Test-Path (Join-Path $nested.FullName 'UPR-FVX.jar'))) {
        Get-ChildItem $nested.FullName | Move-Item -Destination $uprDir -Force
        Remove-Item $nested.FullName -Recurse -Force
      }
    }
    Write-Host "    UPR-FVX listo en engine/upr-fvx/" -ForegroundColor Green
  } else {
    Write-Host "`n[4/6] UPR-FVX v1.6.4 + Java 25 portable ya instalados." -ForegroundColor Green
  }

  # 5. Descargar xdelta3 y motor Switch Gen 8 si no existen
  $xdeltaBin = Join-Path $toolsDir 'xdelta3.exe'
  if (-not (Test-Path $xdeltaBin)) {
    Write-Host "`n[5/6] Descargando xdelta3 v3.1.0 (parcheador .xdelta)..." -ForegroundColor Cyan
    $xdUrl = 'https://github.com/jmacd/xdelta-gpl/releases/download/v3.1.0/xdelta3-3.1.0-x86_64.exe.zip'
    $xdZip = Join-Path $engineDir 'xdelta3.zip'
    Invoke-WebRequest -Uri $xdUrl -OutFile $xdZip -UseBasicParsing
    Expand-Archive -Path $xdZip -DestinationPath $toolsDir -Force
    Remove-Item $xdZip -Force -ErrorAction SilentlyContinue
    $exe = Get-ChildItem $toolsDir -Filter 'xdelta3*.exe' | Select-Object -First 1
    if ($exe -and $exe.Name -ne 'xdelta3.exe') { Move-Item $exe.FullName $xdeltaBin -Force }
  }

  $swshScript = Join-Path $swshDir 'CustomSwShRandomizer.ps1'
  if (-not (Test-Path $swshScript)) {
    Write-Host "    Instalando motor Nintendo Switch Gen 8 (Pokemon Espada/Escudo v1.3.2 + ExLaunch)..." -ForegroundColor Cyan
    if (Get-Command git -ErrorAction SilentlyContinue) {
      git clone --depth 1 https://github.com/JonatanUHC/PokeFeurRandomSWSH.git $swshDir
    } else {
      $swshZip = Join-Path $engineDir 'swsh-engine.zip'
      Invoke-WebRequest -Uri 'https://github.com/JonatanUHC/PokeFeurRandomSWSH/archive/refs/heads/main.zip' -OutFile $swshZip -UseBasicParsing
      Expand-Archive -Path $swshZip -DestinationPath $engineDir -Force
      Remove-Item $swshZip -Force -ErrorAction SilentlyContinue
      $extracted = Join-Path $engineDir 'PokeFeurRandomSWSH-main'
      if (Test-Path $extracted) { Move-Item $extracted $swshDir -Force }
    }
    Write-Host "    Motor Switch Gen 8 listo en engine/swsh-engine/" -ForegroundColor Green
  } else {
    Write-Host "`n[5/6] xdelta3 y Motor Switch Gen 8 ya instalados." -ForegroundColor Green
  }

  # 6. Crear acceso directo en Escritorio y Menu Inicio con icono personalizado
  $shortcutScript = Join-Path $root 'scripts\create-shortcut.ps1'
  if (Test-Path $shortcutScript) {
    Write-Host "`n[6/6] Creando acceso directo con icono en el Escritorio y Menu Inicio..." -ForegroundColor Cyan
    & $shortcutScript
  }

  Write-Host "`n================================================================" -ForegroundColor Green
  Write-Host "  PokeRandomizer Studio v2.6 (Gen 1-8 + Switch) LISTO!" -ForegroundColor Green
  Write-Host "  Abre 'PokeRandomizer Studio' en tu Escritorio o Iniciar_PokeRandomizer.bat" -ForegroundColor Green
  Write-Host "================================================================`n" -ForegroundColor Green
} finally {
  Pop-Location
}
