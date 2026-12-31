# Builds a 100% self-contained All-in-One Windows Portable Bundle of PokeRandomizer Studio v2.6
# Zero Node.js install, zero Python install, zero Java install, zero npm install on any target PC!
# Output:
#   release\PokeRandomizer-Studio-v2.6-Portable\
#   release\PokeRandomizer-Studio-v2.6-Portable.zip

param(
  [switch]$SkipZip
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$releaseRoot = Join-Path $root 'release'
$bundleName = 'PokeRandomizer-Studio-v2.6-Portable'
$bundleDir = Join-Path $releaseRoot $bundleName
$zipOut = Join-Path $releaseRoot "$bundleName.zip"

Push-Location $root
try {
  Write-Host "`n[1/4] Compilando interfaz (dist/) y servidor standalone (dist-server/server.mjs)..." -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build fallo." }

  Write-Host "`n[2/4] Asegurando runtimes portables (Node.js + Python 3 + Java 25/UPR-FVX + Switch Gen 8 + xdelta3)..." -ForegroundColor Cyan
  & (Join-Path $root 'setup.ps1') -ForcePortableRuntimes

  Write-Host "`n[3/4] Ensamblando paquete todo-en-uno en release\$bundleName\ (sin node_modules ni archivos temporales)..." -ForegroundColor Cyan
  if (Test-Path $bundleDir) { Remove-Item $bundleDir -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $bundleDir | Out-Null

  # Copy launchers, assets, compiled frontend & standalone server
  Copy-Item (Join-Path $root 'Iniciar_PokeRandomizer.bat') $bundleDir -Force
  Copy-Item (Join-Path $root 'Crear_Acceso_Directo.bat') $bundleDir -Force
  Copy-Item (Join-Path $root 'README.md') $bundleDir -Force
  Copy-Item (Join-Path $root 'assets') (Join-Path $bundleDir 'assets') -Recurse -Force
  Copy-Item (Join-Path $root 'dist') (Join-Path $bundleDir 'dist') -Recurse -Force
  Copy-Item (Join-Path $root 'dist-server') (Join-Path $bundleDir 'dist-server') -Recurse -Force

  $bundleScripts = Join-Path $bundleDir 'scripts'
  New-Item -ItemType Directory -Force -Path $bundleScripts | Out-Null
  foreach ($sf in @('launch-desktop.ps1', 'launch-silent.vbs', 'create-shortcut.ps1', 'UprCliRunner.class')) {
    Copy-Item (Join-Path $root "scripts\$sf") $bundleScripts -Force
  }

  # Copy lean engine runtimes (only what's needed at runtime — skip npm/npx docs, .git, test caches)
  $bundleEngine = Join-Path $bundleDir 'engine'
  New-Item -ItemType Directory -Force -Path $bundleEngine, (Join-Path $bundleEngine 'jobs'), (Join-Path $bundleEngine 'rooms') | Out-Null

  # Portable Node.js: only node.exe is needed to execute dist-server/server.mjs!
  $bundleNode = Join-Path $bundleEngine 'node'
  New-Item -ItemType Directory -Force -Path $bundleNode | Out-Null
  Copy-Item (Join-Path $root 'engine\node\node.exe') (Join-Path $bundleNode 'node.exe') -Force

  # Portable Python 3 embeddable (~11 MB)
  Copy-Item (Join-Path $root 'engine\python') (Join-Path $bundleEngine 'python') -Recurse -Force

  # UPR-FVX + Java 25 portable
  Copy-Item (Join-Path $root 'engine\upr-fvx') (Join-Path $bundleEngine 'upr-fvx') -Recurse -Force

  # Switch Gen 8 engine (exclude .git folder to keep clean & light)
  $swshDst = Join-Path $bundleEngine 'swsh-engine'
  New-Item -ItemType Directory -Force -Path $swshDst | Out-Null
  Get-ChildItem (Join-Path $root 'engine\swsh-engine') -Force | Where-Object { $_.Name -ne '.git' } | ForEach-Object {
    Copy-Item $_.FullName $swshDst -Recurse -Force
  }

  # Tools (xdelta3.exe, plus cloudflared.exe if already downloaded)
  Copy-Item (Join-Path $root 'engine\tools') (Join-Path $bundleEngine 'tools') -Recurse -Force

  $totalMb = ((Get-ChildItem $bundleDir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)
  Write-Host ("    Carpeta portable lista: {0:N1} MB (Node + Python + Java 25 + UPR-FVX + Switch Gen 8 + App)" -f $totalMb) -ForegroundColor Green

  if (-not $SkipZip) {
    Write-Host "`n[4/4] Comprimiendo release\$bundleName.zip..." -ForegroundColor Cyan
    if (Test-Path $zipOut) { Remove-Item $zipOut -Force }
    $sevenZip = 'C:\Program Files\7-Zip\7z.exe'
    if (Test-Path $sevenZip) {
      & $sevenZip a -tzip -mx=5 $zipOut $bundleDir | Out-Null
    } else {
      Compress-Archive -Path $bundleDir -DestinationPath $zipOut -Force
    }
    $zipMb = ((Get-Item $zipOut).Length / 1MB)
    Write-Host ("    ZIP todo-en-uno listo: release\{0}.zip ({1:N1} MB)" -f $bundleName, $zipMb) -ForegroundColor Green
  }

  Write-Host "`n================================================================" -ForegroundColor Green
  Write-Host "  PAQUETE PORTABLE TODO-EN-UNO GENERADO CON EXITO!" -ForegroundColor Green
  Write-Host "  En cualquier PC Windows sin Node/Java/Python:" -ForegroundColor Green
  Write-Host "  Descomprime el ZIP y haz doble clic en Iniciar_PokeRandomizer.bat" -ForegroundColor Green
  Write-Host "================================================================`n" -ForegroundColor Green
} finally {
  Pop-Location
}
