param(
  [string]$Repo = "https://github.com/NidMini/Save-My-Boss.git",
  [string]$Message = "Save My Boss: KUB mainnet game + $BOSS/USDT LP UI"
)

# Push the workspace to GitHub using GH_TOKEN from the environment.
# The token is never written to a file and the remote URL is restored afterwards.
$ErrorActionPreference = "Stop"
$gitExe = Join-Path $env:LOCALAPPDATA "Temp\opencode\mingit\cmd\git.exe"
if (-not (Test-Path $gitExe)) { $gitExe = "git" }
if (-not $env:GH_TOKEN) { throw "Set GH_TOKEN (classic PAT with public_repo) before running this script." }

$env:GIT_TERMINAL_PROMPT = "0"
$token = $env:GH_TOKEN
$authRepo = $Repo -replace "https://", "https://x-access-token:$token@"

function Invoke-Git([string[]]$Args, [switch]$AllowFail) {
  $out = & $gitExe @Args 2>&1
  $code = $LASTEXITCODE
  $safe = ($out | Out-String) -replace [regex]::Escape($token), "***"
  if ($safe.Trim()) { Write-Host $safe }
  if ($code -ne 0 -and -not $AllowFail) { throw "git $($Args -join ' ') failed with $code" }
  return $code
}

$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  if (-not (Test-Path ".git")) { Invoke-Git @("init", "-b", "main") }
  Invoke-Git @("config", "user.name", "NidMini") | Out-Null
  Invoke-Git @("config", "user.email", "nidmini@users.noreply.github.com") | Out-Null
  Invoke-Git @("remote", "remove", "origin") -AllowFail | Out-Null
  Invoke-Git @("remote", "add", "origin", $Repo) | Out-Null
  Invoke-Git @("add", "-A") | Out-Null
  Invoke-Git @("commit", "-m", $Message) -AllowFail | Out-Null
  Invoke-Git @("remote", "set-url", "origin", $authRepo) | Out-Null
  try {
    Invoke-Git @("push", "-u", "origin", "main", "--force")
  } finally {
    Invoke-Git @("remote", "set-url", "origin", $Repo) -AllowFail | Out-Null
  }
  Write-Host "Pushed to $Repo" -ForegroundColor Green
} finally {
  Pop-Location
}
