param([string]$PublicBaseUrl = 'http://localhost:5173', [ValidateSet('.env', '.env.test')][string]$OutputFile = '.env')

$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root $OutputFile
if (Test-Path -LiteralPath $target) { throw "$OutputFile already exists; no file was changed." }

function New-Secret {
    [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
}

$content = Get-Content -LiteralPath (Join-Path $root '.env.example') -Raw
$content = $content.Replace('DB_PASSWORD=GENERATE_BEFORE_RUN', "DB_PASSWORD=$(New-Secret)")
$content = $content.Replace('JWT_SECRET=GENERATE_BEFORE_RUN', "JWT_SECRET=$(New-Secret)")
$content = $content.Replace('PUBLIC_BASE_URL=https://example.invalid', "PUBLIC_BASE_URL=$PublicBaseUrl")
$content = $content.Replace('DEV_MODE=false', 'DEV_MODE=true')
[IO.File]::WriteAllText($target, $content)

$adminFile = Join-Path $root 'admin_passwords.txt'
if (-not (Test-Path -LiteralPath $adminFile)) {
    [IO.File]::WriteAllText($adminFile, "admin: $(New-Secret)`n")
    Write-Output 'Created admin_passwords.txt with one administrator. Keep it private.'
}
Write-Output "Created $OutputFile with generated credentials. Keep it private."
