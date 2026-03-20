$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$client = Join-Path $root "scripts/web_game_playwright_client.js"
$actions = Join-Path $root "tests/actions_full_flow.json"
$outDir = Join-Path $root "output/web-game"
$url = "http://127.0.0.1:4173/index.html"

if (Test-Path $outDir) {
  Remove-Item $outDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$server = Start-Process -FilePath "python" -ArgumentList "-m http.server 4173 --directory `"$root`"" -PassThru
Start-Sleep -Milliseconds 1400

try {
  node $client --url $url --actions-file $actions --iterations 1 --pause-ms 380 --screenshot-dir (Join-Path $outDir "full_flow")
  if ($LASTEXITCODE -ne 0) {
    throw "Playwright full flow failed."
  }

  $stateFile = Join-Path $outDir "full_flow/state-0.json"
  if (!(Test-Path $stateFile)) {
    throw "No se genero state-0.json en el flujo Playwright."
  }
  $state = Get-Content $stateFile -Raw | ConvertFrom-Json
  if ($state.screen -ne "final") {
    throw "La corrida Playwright no llego a pantalla final. screen=$($state.screen)"
  }
  if ($state.historyLength -lt 12) {
    throw "La corrida Playwright no completo 12 semanas. historyLength=$($state.historyLength)"
  }
}
finally {
  if ($server -and !$server.HasExited) {
    Stop-Process -Id $server.Id -Force
  }
}

Write-Host "Playwright flow completado. Revise output/web-game."
