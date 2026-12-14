param(
    [string]$DownloadUrl = "https://github.com/YOUR-USER/nstwar-launcher/releases/download/v1.0/ui.zip"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$uiDir = Join-Path $root "ui"
$distDir = Join-Path $root "dist"
$stageDir = Join-Path $distDir "_ui_stage"
$outZip = Join-Path $distDir "ui.zip"

New-Item -ItemType Directory -Force -Path $distDir | Out-Null
if (Test-Path $stageDir) { Remove-Item $stageDir -Recurse -Force }
if (Test-Path $outZip) { Remove-Item $outZip -Force }

# FiveM reads `app/index.html` and `loadscreen/index.html` inside `citizen/ui.zip`
$appStage = Join-Path $stageDir "app"
$loadStage = Join-Path $stageDir "loadscreen"
New-Item -ItemType Directory -Force -Path $appStage, $loadStage | Out-Null

Copy-Item -Path "$uiDir\*" -Destination $appStage -Recurse -Force

# Minimal NSTWAR loadscreen fallback
$loadHtml = @"
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    html,body{margin:0;width:100%;height:100%;background:#070406 url('../app/assets/bg.jpg') center/cover no-repeat;display:flex;align-items:flex-end;justify-content:center;font-family:'Segoe UI',sans-serif;color:#fff;}
    .bar{margin-bottom:48px;padding:12px 28px;border-radius:999px;background:rgba(14,5,8,0.82);border:1px solid rgba(255,45,58,0.45);font-weight:700;letter-spacing:1px;}
  </style>
</head>
<body>
  <div class="bar">ĐANG TẢI DỮ LIỆU NSTWAR PVP...</div>
</body>
</html>
"@
Set-Content -Path (Join-Path $loadStage "index.html") -Value $loadHtml -Encoding UTF8

# Use .NET ZipFile with forward slashes so FiveM VFS reads paths cleanly
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $outZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

Remove-Item $stageDir -Recurse -Force
Write-Host "Packed FiveM-compatible UI successfully: $outZip" -ForegroundColor Cyan

& "$PSScriptRoot\hash-custom-file.ps1" -FilePath $outZip -TargetName "citizen/ui.zip" -DownloadUrl $DownloadUrl
