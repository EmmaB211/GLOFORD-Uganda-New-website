$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path '.env')) {
  Copy-Item '.env.example' '.env'
  Write-Host 'Created .env from .env.example.' -ForegroundColor Green
} else {
  Write-Host '.env already exists; leaving it unchanged.' -ForegroundColor Yellow
  Write-Host 'If this is a fresh setup and you want new secrets, back up and remove .env first.'
  exit 0
}

function New-HexSecret([int]$bytes) {
  $buffer = New-Object byte[] $bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($buffer) } finally { $rng.Dispose() }
  return ([BitConverter]::ToString($buffer)).Replace('-', '').ToLowerInvariant()
}

$dbPassword = New-HexSecret 24
$rootPassword = New-HexSecret 24
$jwtSecret = New-HexSecret 48
$content = Get-Content '.env' -Raw
$content = $content.Replace('CHANGE_THIS_DATABASE_PASSWORD', $dbPassword)
$content = $content.Replace('CHANGE_THIS_ROOT_PASSWORD', $rootPassword)
$content = $content.Replace('REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_64_CHARACTERS', $jwtSecret)
Set-Content -Path '.env' -Value $content -NoNewline -Encoding utf8
Write-Host 'Generated unique local database and JWT secrets in .env.' -ForegroundColor Green
Write-Host 'Next: install Docker Desktop, then run: docker compose up -d'
