$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$aiBuildRoot = $PSScriptRoot
$aiOutputDirectory = Join-Path $aiBuildRoot 'dist'
New-Item -ItemType Directory -Path $aiOutputDirectory -Force | Out-Null
$aiManifest = Get-Content -LiteralPath (Join-Path $aiBuildRoot 'module.json') -Raw | ConvertFrom-Json
$aiOutputPath = Join-Path $aiOutputDirectory "pf1-ai-$($aiManifest.version).zip"
$aiStream = [System.IO.File]::Open($aiOutputPath, [System.IO.FileMode]::Create)
$aiArchive = [System.IO.Compression.ZipArchive]::new($aiStream, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  # Distribute this module's runtime files only.
  $aiFiles = @(
    foreach ($aiName in @('module.json', 'LICENSE', 'README.md')) {
      Get-Item -LiteralPath (Join-Path $aiBuildRoot $aiName)
    }
    foreach ($aiDirectory in @('scripts', 'styles', 'templates', 'lang')) {
      Get-ChildItem -LiteralPath (Join-Path $aiBuildRoot $aiDirectory) -Recurse -File
    }
  )
  foreach ($aiFile in $aiFiles) {
    $aiRelativePath = [System.IO.Path]::GetRelativePath($aiBuildRoot, $aiFile.FullName).Replace('\', '/')
    $aiEntry = $aiArchive.CreateEntry("pf1-ai/$aiRelativePath", [System.IO.Compression.CompressionLevel]::Optimal)
    $aiEntryStream = $aiEntry.Open()
    $aiInputStream = [System.IO.File]::OpenRead($aiFile.FullName)
    try { $aiInputStream.CopyTo($aiEntryStream) } finally { $aiInputStream.Dispose(); $aiEntryStream.Dispose() }
  }
} finally { $aiArchive.Dispose(); $aiStream.Dispose() }
Get-Item -LiteralPath $aiOutputPath | Select-Object FullName,Length
