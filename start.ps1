# Builds and opens the App Installer window for development.
# Installs dependencies and downloads the Electron binary first if they are missing.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    throw 'pnpm was not found. Install Node 24 and run "corepack enable" first.'
}

if (-not (Test-Path -LiteralPath 'node_modules')) {
    pnpm install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# electron/install.js writes path.txt once the binary is downloaded.
if (-not (Test-Path -LiteralPath 'node_modules/electron/path.txt')) {
    node node_modules/electron/install.js
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

pnpm start
exit $LASTEXITCODE
