$ErrorActionPreference = "Stop"

powershell -ExecutionPolicy Bypass -File .\tests\run_playwright_click_checks.ps1
if ($LASTEXITCODE -ne 0) {
  throw "Click checks failed."
}

powershell -ExecutionPolicy Bypass -File .\tests\run_playwright_flow.ps1
if ($LASTEXITCODE -ne 0) {
  throw "Full flow regression failed."
}

powershell -ExecutionPolicy Bypass -File .\tests\run_playwright_scene_editor.ps1
if ($LASTEXITCODE -ne 0) {
  throw "Scene editor checks failed."
}

Write-Host "Playwright suite completa OK."
