import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

function parseArgs(argv) {
  const args = {
    url: "http://127.0.0.1:4173/index.html?testMode=operate",
    outDir: "output/web-game-click/038_deselect_to_parameters",
  };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--url" && next) {
      args.url = next;
      i += 1;
    } else if (arg === "--out-dir" && next) {
      args.outDir = next;
      i += 1;
    }
  }
  return args;
}

function assertCondition(condition, message) {
  if (!condition) throw new Error(message);
}

async function readState(page) {
  const raw = await page.evaluate(() => {
    if (typeof window.render_game_to_text === "function") {
      return window.render_game_to_text();
    }
    return null;
  });
  if (!raw) throw new Error("render_game_to_text did not return data.");
  return JSON.parse(raw);
}

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 980 } });

  await page.goto(args.url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".iso-unit", { timeout: 10000 });

  await page.locator(".iso-unit").first().click();
  const selectedState = await readState(page);
  assertCondition(selectedState.activeContextView === "moduleDetail", "Module selection did not open detail view.");
  assertCondition(Boolean(selectedState.selectedModuleId), "Module selection did not set selectedModuleId.");

  await page.locator("#iso-scene").click({ position: { x: 520, y: 120 } });
  const clearedState = await readState(page);
  assertCondition(clearedState.activeContextView === "parameters", "Background click did not switch to parameters.");
  assertCondition(clearedState.selectedModuleId === null, "Background click did not clear selectedModuleId.");
  assertCondition(clearedState.selectedSceneTarget === null, "Background click did not clear selectedSceneTarget.");

  fs.writeFileSync(path.join(args.outDir, "state-0.json"), JSON.stringify(clearedState, null, 2));
  await page.screenshot({ path: path.join(args.outDir, "shot-0.png"), fullPage: true });
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
