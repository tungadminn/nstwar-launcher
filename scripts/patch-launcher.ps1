param(
    [Parameter(Mandatory = $true)]
    [string]$FivemRepoPath,

    [string]$ProductName = "NSTWAR",
    [string]$UpdaterUrl = "https://nstwar-metadata-proxy.tungnhi0203.workers.dev",
    [string]$LinkProtocol = "nstwar",
    [string]$IconPath = "",
    [string]$BackdropPath = ""
)

$ErrorActionPreference = "Stop"

$launcherDir = Join-Path $FivemRepoPath "code\client\launcher"
$configHeader = Join-Path $launcherDir "LauncherConfig.h"
$premakeFile = Join-Path $launcherDir "premake5.lua"

if (-not (Test-Path $configHeader)) {
    throw "LauncherConfig.h not found at $configHeader"
}

Write-Host "[1/4] Patching LauncherConfig.h..."
$content = Get-Content $configHeader -Raw
$content = $content -replace '#define CFX_UPDATER_URL "[^"]+"', "#define CFX_UPDATER_URL `"$UpdaterUrl`""
$content = $content -replace '#define PRODUCT_NAME L"FiveM"', "#define PRODUCT_NAME L`"$ProductName`""
$content = $content -replace '#define LINK_PROTOCOL L"fivem"', "#define LINK_PROTOCOL L`"$LinkProtocol`""
Set-Content -Path $configHeader -Value $content -Encoding UTF8 -NoNewline

Write-Host "[2/4] Patching launcher premake5.lua targetname..."
$premake = Get-Content $premakeFile -Raw
$premake = $premake -replace 'targetname "FiveM"', "targetname `"$ProductName`""
Set-Content -Path $premakeFile -Value $premake -Encoding UTF8 -NoNewline

if ($IconPath -and (Test-Path $IconPath)) {
    Write-Host "[3/4] Replacing launcher icon from $IconPath..."
    $targetIcon = Join-Path $launcherDir "fivem.ico"
    if (Test-Path $targetIcon) {
        Copy-Item -Path $IconPath -Destination $targetIcon -Force
        Write-Host "  Replaced $targetIcon"
    }
} else {
    Write-Host "[3/4] No custom icon provided; keeping default icon."
}

if ($BackdropPath -and (Test-Path $BackdropPath)) {
    Write-Host "[4/4] Replacing splash backdrop.png from $BackdropPath..."
    $targetBackdrop = Join-Path $launcherDir "backdrop.png"
    Copy-Item -Path $BackdropPath -Destination $targetBackdrop -Force
    Write-Host "  Replaced $targetBackdrop"
} else {
    Write-Host "[4/4] No custom backdrop provided; keeping default."
}

Write-Host "Patch complete! Product=$ProductName, UpdaterUrl=$UpdaterUrl"
