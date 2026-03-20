$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$script = Join-Path $root "tests/scene_editor_playwright.mjs"
$outDir = Join-Path $root "output/scene-editor"
$url = "http://127.0.0.1:4173/scene_editor.html"

if (Test-Path $outDir) {
  Remove-Item $outDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$server = Start-Process -FilePath "python" -ArgumentList "-m http.server 4173 --directory `"$root`"" -PassThru
Start-Sleep -Milliseconds 1400

try {
  node $script --url $url --out-dir $outDir
  if ($LASTEXITCODE -ne 0) {
    throw "Scene editor Playwright checks failed."
  }

  $stateFile = Join-Path $outDir "state-final.json"
  if (!(Test-Path $stateFile)) {
    throw "No se genero state-final.json para scene editor."
  }
}
finally {
  if ($server -and !$server.HasExited) {
    Stop-Process -Id $server.Id -Force
  }
}

Write-Host "Playwright scene editor checks completados."
