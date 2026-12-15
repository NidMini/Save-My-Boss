param(
  [string]$Repo = "https://github.com/NidMini/Save-My-Boss.git"
)

# Push the workspace to GitHub using GH_TOKEN from the environment.
# The token is masked in all output and never written to a file.
$gitExe = Join-Path $env:LOCALAPPDATA "Temp\opencode\mingit\cmd\git.exe"
if (-not (Test-Path $gitExe)) { $gitExe = "git" }
if (-not $env:GH_TOKEN) { throw "Set GH_TOKEN (PAT with Contents: write) before running this script." }

$token = $env:GH_TOKEN
$authRepo = $Repo -replace "https://", "https://x-access-token:$token@"
$root = Split-Path -Parent $PSScriptRoot

function Show-Git([string]$Text) {
  $safe = $Text -replace [regex]::Escape($token), "***"
  if ($safe.Trim()) { Write-Host $safe }
}

Push-Location $root
try {
  & $gitExe remote remove origin 2>&1 | ForEach-Object { Show-Git $_ }
  & $gitExe remote add origin $Repo 2>&1 | ForEach-Object { Show-Git $_ }
  & $gitExe remote set-url origin $authRepo 2>&1 | ForEach-Object { Show-Git $_ }
  & $gitExe push -u origin main --force 2>&1 | ForEach-Object { Show-Git $_ }
  $code = $LASTEXITCODE
  & $gitExe remote set-url origin $Repo 2>&1 | ForEach-Object { Show-Git $_ }
  if ($code -ne 0) { throw "git push failed with $code" }
  Write-Host "Pushed to $Repo" -ForegroundColor Green
} finally {
  Pop-Location
}
