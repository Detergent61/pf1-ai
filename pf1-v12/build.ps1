$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$aiManifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'module.json') -Raw | ConvertFrom-Json
$aiOutput = Join-Path (Split-Path -Parent $PSScriptRoot) 'dist\pf1-v12'
New-Item -ItemType Directory -Path $aiOutput -Force | Out-Null
$aiArchivePath = Join-Path $aiOutput ("pf1-ai-$($aiManifest.version)-pf1-v12.zip")
$aiTempPath = Join-Path $aiOutput ([guid]::NewGuid().ToString('N') + '.tmp')
$aiFiles = @('module.json', 'LICENSE', 'README.md', 'scripts/main.mjs', 'scripts/model.mjs',
  'scripts/sheet.mjs', 'scripts/links.mjs', 'styles/ai.css', 'templates/main.hbs',
  'templates/header.hbs', 'templates/summary.hbs', 'lang/en.json')
try {
  $aiZip = [IO.Compression.ZipFile]::Open($aiTempPath, 'Create')
  try {
    foreach ($aiFile in $aiFiles) {
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($aiZip, (Join-Path $PSScriptRoot $aiFile), "pf1-ai/$aiFile", 'Optimal') | Out-Null
    }
  } finally { $aiZip.Dispose() }
  $aiZip = [IO.Compression.ZipFile]::OpenRead($aiTempPath)
  try {
    if ($aiZip.Entries.Count -ne $aiFiles.Count) { throw 'Unexpected archive file count' }
    foreach ($aiFile in $aiFiles) {
      $aiEntry = $aiZip.GetEntry("pf1-ai/$aiFile")
      if (-not $aiEntry) { throw "Missing archive entry: $aiFile" }
      $aiStream = $aiEntry.Open()
      try { $aiHash = (Get-FileHash -InputStream $aiStream -Algorithm SHA256).Hash } finally { $aiStream.Dispose() }
      if ($aiHash -ne (Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $aiFile)).Hash) { throw "Archive mismatch: $aiFile" }
    }
  } finally { $aiZip.Dispose() }
  Move-Item -LiteralPath $aiTempPath -Destination $aiArchivePath -Force
  Get-Item -LiteralPath $aiArchivePath | Select-Object FullName,Length
} finally {
  if (Test-Path -LiteralPath $aiTempPath -PathType Leaf) { Remove-Item -LiteralPath $aiTempPath }
}
