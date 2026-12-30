# PokeRandomizer Studio v2.6 — Native Desktop App Launcher (Windows · Zero-Install Portable)
# Uses bundled engine\node\node.exe (or system node) + standalone dist-server\server.mjs (no node_modules needed!),
# starts the local server minimized if not running, and opens in a native frameless Desktop Window.

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$port = 4173
$url = "http://localhost:$port"

function Show-ErrorPopup([string]$msg) {
  Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue
  [System.Windows.Forms.MessageBox]::Show($msg, 'PokeRandomizer Studio', 'OK', 'Warning') | Out-Null
}

function Resolve-NodeExe {
  $portable = Join-Path $root 'engine\node\node.exe'
  if (Test-Path $portable) { return $portable }
  $sys = Get-Command node -ErrorAction SilentlyContinue
  if ($sys) { return $sys.Source }
  return $null
}

# 1. Auto-run zero-install portable setup if Node, dist, or server bundle is missing
$nodeExe = Resolve-NodeExe
$distHtml = Join-Path $root 'dist\index.html'
$distServer = Join-Path $root 'dist-server\server.mjs'
$hasServer = (Test-Path $distServer) -or (Test-Path (Join-Path $root 'node_modules'))

if (-not $nodeExe -or -not (Test-Path $distHtml) -or -not $hasServer) {
  $setupScript = Join-Path $root 'setup.ps1'
  $p = Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$setupScript`"" -WorkingDirectory $root -Wait -PassThru
  if ($p.ExitCode -ne 0) {
    Show-ErrorPopup "La preparacion inicial no pudo completarse. Ejecuta Iniciar_PokeRandomizer.bat para ver el detalle."
    exit 1
  }
  $nodeExe = Resolve-NodeExe
}

if (-not $nodeExe) {
  Show-ErrorPopup "No se encontro Node.js portable ni del sistema. Ejecuta Iniciar_PokeRandomizer.bat para descargarlo automaticamente."
  exit 1
}

# 2. Check if server is already running; if not, start minimized in background
function Test-ServerReady {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/status" -UseBasicParsing -TimeoutSec 2
    return ($r.StatusCode -eq 200)
  } catch {
    return $false
  }
}

if (-not (Test-ServerReady)) {
  if (Test-Path $distServer) {
    $cmdArgs = "/c title PokeRandomizer Studio Server (No cerrar mientras juegas) && `"$nodeExe`" `"$distServer`""
  } else {
    $cmdArgs = "/c title PokeRandomizer Studio Server (No cerrar mientras juegas) && npx tsx server/index.ts"
  }
  Start-Process cmd.exe -ArgumentList $cmdArgs -WorkingDirectory $root -WindowStyle Minimized
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 350
    if (Test-ServerReady) { break }
  }
}

# 3. Open in Native App Window Mode (Chrome or Edge --app=URL -> no browser tabs/bar!)
$browserCandidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)

$appBrowser = $browserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($appBrowser) {
  Start-Process -FilePath $appBrowser -ArgumentList "--app=$url --window-size=1280,860"
} else {
  Start-Process $url
}
