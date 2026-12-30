# Creates clean Windows Desktop & Start Menu shortcuts with custom Pokeball Studio icon
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$vbsPath = Join-Path $root 'scripts\launch-silent.vbs'
$iconPath = Join-Path $root 'assets\icon.ico'

$wsh = New-Object -ComObject WScript.Shell

$targets = @(
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'PokeRandomizer Studio.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'PokeRandomizer Studio.lnk')
)

foreach ($lnkPath in $targets) {
  try {
    $sc = $wsh.CreateShortcut($lnkPath)
    $sc.TargetPath = "$env:SystemRoot\System32\wscript.exe"
    $sc.Arguments = "//B `"$vbsPath`""
    $sc.WorkingDirectory = $root
    $sc.Description = 'PokeRandomizer Studio v2.6 — Servidor Multijugador & Randomizer Universal (Gen 1-8 + Switch)'
    if (Test-Path $iconPath) {
      $sc.IconLocation = "$iconPath,0"
    }
    $sc.Save()
    Write-Host "Acceso directo creado: $lnkPath" -ForegroundColor Green
  } catch {
    Write-Host "No se pudo crear acceso directo en $lnkPath : $_" -ForegroundColor Yellow
  }
}
