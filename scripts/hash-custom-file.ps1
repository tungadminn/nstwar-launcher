param(
    [Parameter(Mandatory = $true)]
    [string]$FilePath,

    [Parameter(Mandatory = $true)]
    [string]$TargetName,

    [Parameter(Mandatory = $true)]
    [string]$DownloadUrl
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $FilePath)) {
    throw "File not found: $FilePath"
}

$item = Get-Item $FilePath
$sha1 = (Get-FileHash -Path $FilePath -Algorithm SHA1).Hash.ToUpper()
$sha256 = (Get-FileHash -Path $FilePath -Algorithm SHA256).Hash.ToUpper()

$snippet = @"
  {
    name: "$TargetName",
    size: $($item.Length),
    compressedSize: $($item.Length),
    sha1: "$sha1",
    sha256: "$sha256",
    url: "$DownloadUrl"
  },
"@

Write-Host "Copy and paste this into CUSTOM_OVERRIDES in worker/src/index.js:" -ForegroundColor Green
Write-Host $snippet
