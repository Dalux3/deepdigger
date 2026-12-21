# make-zip.ps1 – Packs the game as a ZIP for CrazyGames (or other game sites).
#
# Usage (in the deep-digger folder, in PowerShell):
#   .\make-zip.ps1
#   (if Windows blocks the script: powershell -ExecutionPolicy Bypass -File .\make-zip.ps1)
#
# Result: dist\deep-digger-YYYY-MM-DD.zip
# index.html sits at the top of the ZIP (not in a subfolder) – that's what CrazyGames wants.
# The paths in the ZIP use forward slashes (src/main.js). The built-in
# Compress-Archive of Windows PowerShell 5 writes backslashes, which break on
# Linux servers. That's why we pack it ourselves here.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = $PSScriptRoot
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist ("deep-digger-{0}.zip" -f (Get-Date -Format 'yyyy-MM-dd'))

# Safety check: debug must be off
$balance = Get-Content (Join-Path $root 'src\config\balance.js') -Raw
if ($balance -match 'export const DEBUG = true') {
  Write-Warning 'DEBUG is still on (src/config/balance.js) – set it to false before uploading!'
}

# Only what the game needs
$files = @(Get-Item (Join-Path $root 'index.html'))
foreach ($folder in @('src', 'assets', 'vendor')) {
  $files += Get-ChildItem -Recurse -File (Join-Path $root $folder)
}

if (Test-Path $zip) { Remove-Item -Force $zip }
$archive = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  foreach ($file in $files) {
    # Path relative to the project folder, with "/" instead of "\"
    $name = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $name, 'Optimal') | Out-Null
  }
} finally {
  $archive.Dispose()
}

$sizeMb = [math]::Round((Get-Item $zip).Length / 1MB, 2)
Write-Host "Done: $zip ($($files.Count) files, $sizeMb MB)"
