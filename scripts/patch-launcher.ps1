param(
    [Parameter(Mandatory = $true)]
    [string]$FivemRepoPath,

    [string]$ProductName = "NSTWAR",
    [string]$UpdaterUrl = "https://nstwar-metadata-proxy.YOUR-SUBDOMAIN.workers.dev",
    [string]$LinkProtocol = "nstwar",
    [string]$IconPath = ""
)

$ErrorActionPreference = "Stop"

$launcherDir = Join-Path $FivemRepoPath "code\client\launcher"
$configHeader = Join-Path $launcherDir "LauncherConfig.h"
$premakeFile = Join-Path $launcherDir "premake5.lua"

if (-not (Test-Path $configHeader)) {
    throw "LauncherConfig.h not found at $configHeader"
}

Write-Host "[1/3] Patching LauncherConfig.h..."
$content = Get-Content $configHeader -Raw

# Replace default CFX_UPDATER_URL
$content = $content -replace '#define CFX_UPDATER_URL "[^"]+"', "#define CFX_UPDATER_URL `"$UpdaterUrl`""

# Replace GTA_FIVE PRODUCT_NAME and LINK_PROTOCOL
$content = $content -replace '#define PRODUCT_NAME L"FiveM"', "#define PRODUCT_NAME L`"$ProductName`""
$content = $content -replace '#define LINK_PROTOCOL L"fivem"', "#define LINK_PROTOCOL L`"$LinkProtocol`""

Set-Content -Path $configHeader -Value $content -Encoding UTF8 -NoNewline

Write-Host "[2/3] Patching launcher premake5.lua targetname..."
$premake = Get-Content $premakeFile -Raw
$premake = $premake -replace 'targetname "FiveM"', "targetname `"$ProductName`""
Set-Content -Path $premakeFile -Value $premake -Encoding UTF8 -NoNewline

if ($IconPath -and (Test-Path $IconPath)) {
    Write-Host "[3/3] Replacing launcher icon from $IconPath..."
    $targetIcon = Join-Path $launcherDir "fivem.ico"
    if (Test-Path $targetIcon) {
        Copy-Item -Path $IconPath -Destination $targetIcon -Force
        Write-Host "Replaced $targetIcon"
    } else {
        Write-Warning "Default fivem.ico not found at $targetIcon"
    }
} else {
    Write-Host "[3/3] No custom icon provided; keeping default icon."
}

Write-Host "Patch complete! Product=$ProductName, UpdaterUrl=$UpdaterUrl"
