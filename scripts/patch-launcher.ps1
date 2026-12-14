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

Write-Host "[1/5] Patching LauncherConfig.h..."
$content = Get-Content $configHeader -Raw
$content = $content -replace '#define CFX_UPDATER_URL "[^"]+"', "#define CFX_UPDATER_URL `"$UpdaterUrl`""
$content = $content -replace '#define PRODUCT_NAME L"FiveM"', "#define PRODUCT_NAME L`"$ProductName`""
$content = $content -replace '#define LINK_PROTOCOL L"fivem"', "#define LINK_PROTOCOL L`"$LinkProtocol`""
Set-Content -Path $configHeader -Value $content -Encoding UTF8 -NoNewline

Write-Host "[2/5] Patching launcher premake5.lua targetname..."
$premake = Get-Content $premakeFile -Raw
$premake = $premake -replace 'targetname "FiveM"', "targetname `"$ProductName`""
Set-Content -Path $premakeFile -Value $premake -Encoding UTF8 -NoNewline

Write-Host "[3/5] Rebranding user-facing FiveM text in launcher C++ & RC files..."
$brandFiles = @(
    "launcher.rc",
    "UpdaterUI.cpp",
    "GameCache.cpp",
    "Bootstrap.cpp",
    "Installer.cpp",
    "Main.cpp"
)
foreach ($f in $brandFiles) {
    $fp = Join-Path $launcherDir $f
    if (Test-Path $fp) {
        $txt = Get-Content $fp -Raw
        $txt = $txt -replace 'L"FiveM\.app"', "L`"$ProductName.app`""
        $txt = $txt -replace '"FiveM\.app"', "`"$ProductName.app`""
        $txt = $txt -replace 'L"FiveM"', "L`"$ProductName`""
        $txt = $txt -replace '"FiveM"', "`"$ProductName`""
        $txt = $txt -replace 'Updating FiveM', "Updating $ProductName"
        $txt = $txt -replace 'Starting FiveM', "Starting $ProductName"
        $txt = $txt -replace 'FiveM needs to update', "$ProductName needs to update"
        $txt = $txt -replace 'FiveM: Game data outdated', "$ProductName: Game data outdated"
        $txt = $txt -replace 'local FiveM game data', "local $ProductName game data"
        Set-Content -Path $fp -Value $txt -Encoding UTF8 -NoNewline
        Write-Host "  Rebranded $f"
    }
}

if ($IconPath -and (Test-Path $IconPath)) {
    Write-Host "[4/5] Replacing launcher icon from $IconPath..."
    $targetIcon = Join-Path $launcherDir "fivem.ico"
    if (Test-Path $targetIcon) {
        Copy-Item -Path $IconPath -Destination $targetIcon -Force
        Write-Host "  Replaced $targetIcon"
    }
} else {
    Write-Host "[4/5] No custom icon provided; keeping default icon."
}

if ($BackdropPath -and (Test-Path $BackdropPath)) {
    Write-Host "[5/5] Replacing green FiveM splash backdrop.png with NSTWAR branding..."
    $targetBackdrop = Join-Path $launcherDir "backdrop.png"
    Add-Type -AssemblyName System.Drawing
    $srcImg = [System.Drawing.Image]::FromFile($BackdropPath)
    $bmp = New-Object System.Drawing.Bitmap 512, 512
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($srcImg, 0, 0, 512, 512)
    $g.Dispose()
    $srcImg.Dispose()
    $bmp.Save($targetBackdrop, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "  Replaced $targetBackdrop with 512x512 NSTWAR logo PNG!"
} else {
    Write-Host "[5/5] No custom backdrop provided; keeping default."
}

Write-Host "Full NSTWAR branding patch complete! Product=$ProductName, UpdaterUrl=$UpdaterUrl"
