# PokeRandomizer Studio — Native Desktop App Launcher (Windows)
# Starts the local server cleanly (minimized) if not running, waits until ready,
# and opens the app in a native frameless Desktop Window (Chrome/Edge --app mode).

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$port = 4173
$url = "http://localhost:$port"

function Show-ErrorPopup([string]$msg) {
  Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue
  [System.Windows.Forms.MessageBox]::Show($msg, 'PokeRandomizer Studio', 'OK', 'Warning') | Out-Null
}

# 1. Verify Node.js is installed
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Show-ErrorPopup "Node.js no esta instalado en este PC.`n`nDescargalo gratis (version LTS) desde:`nhttps://nodejs.org`n`nLuego vuelve a abrir PokeRandomizer Studio."
  exit 1
}

# 2. First-run automatic setup if node_modules or dist is missing
if (-not (Test-Path (Join-Path $root 'node_modules')) -or -not (Test-Path (Join-Path $root 'dist\index.html'))) {
  $setupScript = Join-Path $root 'setup.ps1'
  $p = Start-Process powershell.exe -ArgumentList "-ExecutionPolicy Bypass -File `"$setupScript`"" -WorkingDirectory $root -Wait -PassThru
  if ($p.ExitCode -ne 0) {
    Show-ErrorPopup "La instalacion inicial no pudo completarse. Ejecuta Iniciar_PokeRandomizer.bat para ver el detalle."
    exit 1
  }
}

# 3. Check if server is already running; if not, start minimized in background
function Test-ServerReady {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/status" -UseBasicParsing -TimeoutSec 2
    return ($r.StatusCode -eq 200)
  } catch {
    return $false
  }
}

if (-not (Test-ServerReady)) {
  $cmdArgs = "/c title PokeRandomizer Studio Server (No cerrar mientras juegas) && npx tsx server/index.ts"
  Start-Process cmd.exe -ArgumentList $cmdArgs -WorkingDirectory $root -WindowStyle Minimized
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-ServerReady) { break }
  }
}

# 4. Open in Native App Window Mode (Chrome or Edge --app=URL -> no browser tabs/bar!)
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
