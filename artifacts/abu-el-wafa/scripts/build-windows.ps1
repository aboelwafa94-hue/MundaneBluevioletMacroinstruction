$ErrorActionPreference = "Stop"

if ($env:OS -ne "Windows_NT") {
  throw "Run this installer build script from Windows, not from the Replit Linux preview."
}

$workspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot "../../..")).Path
Set-Location $workspaceRoot

foreach ($tool in @("node", "pnpm", "rustc", "cargo")) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "Missing prerequisite: $tool. Install Node.js, pnpm, and Rust before building."
  }
}

$rustOutput = rustc --version
if ($rustOutput -notmatch "rustc (\d+\.\d+\.\d+)") {
  throw "Could not read the Rust compiler version."
}
if ([version]$Matches[1] -lt [version]"1.90.0") {
  throw "Rust 1.90 or newer is required. Detected: $rustOutput"
}

Write-Host "Installing the locked workspace dependencies..."
pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw "pnpm install failed with exit code $LASTEXITCODE" }

Write-Host "Checking PDF import compatibility with older WebView runtimes..."
pnpm --filter @workspace/abu-el-wafa run test:pdf-import
if ($LASTEXITCODE -ne 0) { throw "PDF import regression test failed with exit code $LASTEXITCODE" }

Write-Host "Building the offline-capable NSIS installer..."
pnpm --filter @workspace/abu-el-wafa run desktop:windows:build
if ($LASTEXITCODE -ne 0) { throw "Tauri build failed with exit code $LASTEXITCODE" }

Write-Host "Verifying the bundled PDF worker compatibility prelude..."
pnpm --filter @workspace/abu-el-wafa run test:pdf-worker-bundle
if ($LASTEXITCODE -ne 0) { throw "PDF worker compatibility bundle verification failed with exit code $LASTEXITCODE" }

$targetRoot = Join-Path $workspaceRoot "artifacts/abu-el-wafa/src-tauri/target"
$installer = Get-ChildItem -Path $targetRoot -Filter "*-setup.exe" -Recurse -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1

if (-not $installer) {
  throw "The build completed but no NSIS setup executable was found under $targetRoot."
}

Write-Host "Installer created:"
Write-Host $installer.FullName
Write-Host "The installer is unsigned; Windows may show a SmartScreen warning."

if ($env:GITHUB_OUTPUT) {
  Add-Content -Path $env:GITHUB_OUTPUT -Value "installer_path=$($installer.FullName)" -Encoding utf8
}
