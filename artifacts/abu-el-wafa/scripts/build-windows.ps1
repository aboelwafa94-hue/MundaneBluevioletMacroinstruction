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

function Download-VerifiedAsset {
  param(
    [Parameter(Mandatory = $true)][string]$Uri,
    [Parameter(Mandatory = $true)][string]$Destination,
    [Parameter(Mandatory = $true)][string]$ExpectedSha1,
    [Parameter(Mandatory = $true)][string]$Name
  )

  Write-Host "Downloading $Name with retry support..."
  & curl.exe --fail --location --silent --show-error --retry 8 --retry-all-errors --retry-delay 3 --connect-timeout 30 --max-time 120 --output $Destination $Uri
  if ($LASTEXITCODE -ne 0) {
    throw "Could not download $Name (curl exit code $LASTEXITCODE)."
  }

  $actualSha1 = (Get-FileHash -LiteralPath $Destination -Algorithm SHA1).Hash
  if ($actualSha1 -ne $ExpectedSha1) {
    throw "$Name checksum mismatch. Expected $ExpectedSha1, received $actualSha1."
  }
}

function Test-TauriNsisCache {
  param([Parameter(Mandatory = $true)][string]$NsisRoot)

  $requiredFiles = @(
    "NSIS.exe",
    "makensis.exe",
    "Bin\makensis.exe",
    "Stubs\lzma-x86-unicode",
    "Stubs\lzma_solid-x86-unicode",
    "Plugins\x86-unicode\additional\nsis_tauri_utils.dll",
    "Include\MUI2.nsh",
    "Include\FileFunc.nsh",
    "Include\x64.nsh",
    "Include\nsDialogs.nsh",
    "Include\WinMessages.nsh",
    "Include\Win\COM.nsh",
    "Include\Win\Propkey.nsh",
    "Include\Win\RestartManager.nsh"
  )

  foreach ($relativePath in $requiredFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $NsisRoot $relativePath) -PathType Leaf)) {
      return $false
    }
  }

  $nsisSha1 = (Get-FileHash -LiteralPath (Join-Path $NsisRoot "NSIS.exe") -Algorithm SHA1).Hash
  $pluginSha1 = (Get-FileHash -LiteralPath (Join-Path $NsisRoot "Plugins\x86-unicode\additional\nsis_tauri_utils.dll") -Algorithm SHA1).Hash
  return $nsisSha1 -eq "6D45D4E8CCF18FE1FDAC9164058F356102A2ECF2" -and
    $pluginSha1 -eq "75197FEE3C6A814FE035788D1C34EAD39349B860"
}

function Ensure-TauriNsisCache {
  param([Parameter(Mandatory = $true)][string]$WorkspaceRoot)

  # Tauri stores these tools under src-tauri/target/.tauri when useLocalToolsDir is enabled.
  $tauriToolsRoot = Join-Path $WorkspaceRoot "artifacts\abu-el-wafa\src-tauri\target\.tauri"
  $nsisRoot = Join-Path $tauriToolsRoot "NSIS"
  if (Test-TauriNsisCache -NsisRoot $nsisRoot) {
    Write-Host "Reusing the verified NSIS cache at $nsisRoot."
    return
  }

  if (Test-Path -LiteralPath $nsisRoot) {
    Remove-Item -LiteralPath $nsisRoot -Recurse -Force
  }

  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) "aew-tauri-nsis-$PID"
  if (Test-Path -LiteralPath $tempRoot) {
    Remove-Item -LiteralPath $tempRoot -Recurse -Force
  }
  New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null

  try {
    $nsisArchive = Join-Path $tempRoot "nsis-3.13.zip"
    $pluginDownload = Join-Path $tempRoot "nsis_tauri_utils.dll"

    Download-VerifiedAsset `
      -Uri "https://sourceforge.net/projects/nsis/files/NSIS%203/3.13/nsis-3.13.zip/download" `
      -Destination $nsisArchive `
      -ExpectedSha1 "DB14F8AF2EA346B786C6AE19343F61AAF5E09B8E" `
      -Name "NSIS 3.13"
    Download-VerifiedAsset `
      -Uri "https://github.com/tauri-apps/nsis-tauri-utils/releases/download/nsis_tauri_utils-v0.5.3/nsis_tauri_utils.dll" `
      -Destination $pluginDownload `
      -ExpectedSha1 "75197FEE3C6A814FE035788D1C34EAD39349B860" `
      -Name "Tauri NSIS plugin"

    $extractRoot = Join-Path $tempRoot "extract"
    Expand-Archive -LiteralPath $nsisArchive -DestinationPath $extractRoot -Force
    $extractedNsisRoot = Join-Path $extractRoot "nsis-3.13"
    if (-not (Test-Path -LiteralPath (Join-Path $extractedNsisRoot "NSIS.exe") -PathType Leaf)) {
      throw "The verified NSIS archive did not contain the expected nsis-3.13 package."
    }

    $extractedNsisSha1 = (Get-FileHash -LiteralPath (Join-Path $extractedNsisRoot "NSIS.exe") -Algorithm SHA1).Hash
    if ($extractedNsisSha1 -ne "6D45D4E8CCF18FE1FDAC9164058F356102A2ECF2") {
      throw "The extracted NSIS.exe checksum does not match Tauri's pinned version."
    }

    New-Item -ItemType Directory -Path $tauriToolsRoot -Force | Out-Null
    Move-Item -LiteralPath $extractedNsisRoot -Destination $nsisRoot
    $pluginDirectory = Join-Path $nsisRoot "Plugins\x86-unicode\additional"
    New-Item -ItemType Directory -Path $pluginDirectory -Force | Out-Null
    Copy-Item -LiteralPath $pluginDownload -Destination (Join-Path $pluginDirectory "nsis_tauri_utils.dll") -Force

    if (-not (Test-TauriNsisCache -NsisRoot $nsisRoot)) {
      throw "The prepared NSIS cache is missing a required file or checksum."
    }
    Write-Host "Prepared the verified NSIS cache at $nsisRoot."
  } finally {
    Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Write-Host "Installing the locked workspace dependencies..."
pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw "pnpm install failed with exit code $LASTEXITCODE" }

Write-Host "Checking PDF import compatibility with older WebView runtimes..."
pnpm --filter @workspace/abu-el-wafa run test:pdf-import
if ($LASTEXITCODE -ne 0) { throw "PDF import regression test failed with exit code $LASTEXITCODE" }

Write-Host "Preparing Tauri's pinned NSIS tools to avoid transient download failures..."
Ensure-TauriNsisCache -WorkspaceRoot $workspaceRoot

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
