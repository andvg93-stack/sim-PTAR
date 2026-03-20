$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$client = Join-Path $root "scripts/web_game_playwright_client.js"
$deselectScript = Join-Path $root "tests/simulator_scene_deselect_playwright.mjs"
$actions = Join-Path $root "tests/actions_click_idle.json"
$outDir = Join-Path $root "output/web-game-click"
$url = "http://127.0.0.1:4173/index.html?testMode=operate"

if (Test-Path $outDir) {
  Remove-Item $outDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$server = Start-Process -FilePath "python" -ArgumentList "-m http.server 4173 --directory `"$root`"" -PassThru
Start-Sleep -Milliseconds 1400

function Invoke-ClickCheck {
  param(
    [string]$Name,
    [string]$Selector,
    [string]$ExpectedView,
    [string]$ExpectedTarget = "",
    [switch]$ExpectWeekAdvance
  )

  $shotDir = Join-Path $outDir $Name
  node $client --url $url --actions-file $actions --click-selector $Selector --iterations 1 --pause-ms 320 --screenshot-dir $shotDir
  if ($LASTEXITCODE -ne 0) {
    throw "Playwright click check failed: $Name"
  }

  $statePath = Join-Path $shotDir "state-0.json"
  if (!(Test-Path $statePath)) {
    throw "Missing state file for check: $Name"
  }
  $state = Get-Content $statePath -Raw | ConvertFrom-Json

  if ($state.hasLegacyLeftColumn -ne $false) {
    throw "Legacy left column detected in check: $Name"
  }
  if ($state.controlPanelSplit -ne $false) {
    throw "Legacy right panel split still detected in check: $Name"
  }
  if ($state.topActionBar -ne $true) {
    throw "Top action bar not detected in check: $Name"
  }
  if ($state.activeContextView -ne $ExpectedView) {
    throw "Unexpected activeContextView in $Name. expected=$ExpectedView got=$($state.activeContextView)"
  }
  if ($ExpectedTarget -and $state.selectedSceneTarget -ne $ExpectedTarget) {
    throw "Unexpected selectedSceneTarget in $Name. expected=$ExpectedTarget got=$($state.selectedSceneTarget)"
  }
  if ($ExpectWeekAdvance -and $state.historyLength -lt 1) {
    throw "Execute week did not advance history in check: $Name"
  }
}

function Invoke-StoreCheck {
  param(
    [string]$Name,
    [string]$Selector
  )

  $shotDir = Join-Path $outDir $Name
  node $client --url $url --actions-file $actions --click-selector $Selector --iterations 1 --pause-ms 320 --screenshot-dir $shotDir
  if ($LASTEXITCODE -ne 0) {
    throw "Playwright store check failed: $Name"
  }

  $statePath = Join-Path $shotDir "state-0.json"
  if (!(Test-Path $statePath)) {
    throw "Missing state file for store check: $Name"
  }
  $state = Get-Content $statePath -Raw | ConvertFrom-Json

  if ($state.storeWindowOpen -ne $true) {
    throw "Equipment store window did not open in check: $Name"
  }
}

try {
  Invoke-ClickCheck -Name "01_parameters" -Selector "#action-view-parameters" -ExpectedView "parameters"
  Invoke-ClickCheck -Name "02_maintenance" -Selector "#action-view-maintenance" -ExpectedView "maintenance"
  Invoke-ClickCheck -Name "03_chemicals" -Selector "#action-view-chemicals" -ExpectedView "chemicals"
  Invoke-StoreCheck -Name "035_store_window" -Selector "#action-view-store"
  node $deselectScript --url $url --out-dir (Join-Path $outDir "038_deselect_to_parameters")
  if ($LASTEXITCODE -ne 0) {
    throw "Playwright deselect check failed."
  }
  Invoke-ClickCheck -Name "04_module_detail" -Selector ".iso-unit[data-module-id='screens']" -ExpectedView "moduleDetail" -ExpectedTarget "module:screens"
  Invoke-ClickCheck -Name "05_river_impact" -Selector "#river-hotspot" -ExpectedView "riverImpact" -ExpectedTarget "river"
  Invoke-ClickCheck -Name "06_execute_week" -Selector "#action-run-week" -ExpectedView "summary" -ExpectWeekAdvance
}
finally {
  if ($server -and !$server.HasExited) {
    Stop-Process -Id $server.Id -Force
  }
}

Write-Host "Playwright click checks completados."
