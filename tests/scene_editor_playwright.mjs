import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

function parseArgs(argv) {
  const args = {
    url: "http://127.0.0.1:4173/scene_editor.html",
    outDir: "output/scene-editor",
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
  if (!raw) {
    throw new Error("render_game_to_text did not return data.");
  }
  return JSON.parse(raw);
}

async function waitForEquipmentCount(page, count) {
  await page.waitForFunction(
    (expected) => {
      const fn = window.render_game_to_text;
      if (typeof fn !== "function") return false;
      const parsed = JSON.parse(fn());
      return parsed.equipmentCount === expected;
    },
    count,
    { timeout: 8000 }
  );
}

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 1900, height: 1050 } });
  const consoleErrors = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    consoleErrors.push(String(err));
  });

  const root = process.cwd();
  const bgImage = path.join(root, "assets", "river_receiver.png");
  const eq1 = path.join(root, "assets", "lab_coag_icon.png");
  const eq2 = path.join(root, "assets", "lab_chlor_icon.png");

  await page.goto(args.url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(300);

  const workspaceSize = await page.evaluate(() => {
    const workspace = document.getElementById("workspace");
    return {
      width: workspace?.clientWidth || 0,
      height: workspace?.clientHeight || 0,
    };
  });
  assertCondition(workspaceSize.width === 1000 && workspaceSize.height === 650, "Workspace is not 1000x650.");

  await page.setInputFiles("#bg-file-input", bgImage);
  await page.waitForFunction(() => {
    const fn = window.render_game_to_text;
    if (typeof fn !== "function") return false;
    return JSON.parse(fn()).hasBackground === true;
  });

  await page.selectOption("#equipment-module-select", "coagFloc");
  await page.setInputFiles("#equipment-file-input", eq1);
  await waitForEquipmentCount(page, 1);

  await page.selectOption("#equipment-module-select", "chlorination");
  await page.setInputFiles("#equipment-file-input", eq2);
  await waitForEquipmentCount(page, 2);
  await page.waitForFunction(() => {
    const lock = document.getElementById("prop-lock-aspect");
    return lock?.checked === true && lock?.disabled === true;
  });

  const beforeMove = await readState(page);
  assertCondition(beforeMove.selected !== null, "No equipment selected after equipment import.");

  const selectedItemBox = await page.locator(".equipment-item.is-selected").boundingBox();
  assertCondition(Boolean(selectedItemBox), "Selected equipment has no bounding box.");
  await page.mouse.move(
    selectedItemBox.x + selectedItemBox.width / 2,
    selectedItemBox.y + selectedItemBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    selectedItemBox.x + selectedItemBox.width / 2 + 45,
    selectedItemBox.y + selectedItemBox.height / 2 + 30
  );
  await page.mouse.up();

  const afterMove = await readState(page);
  assertCondition(
    afterMove.selected.x !== beforeMove.selected.x || afterMove.selected.y !== beforeMove.selected.y,
    "Equipment did not move after drag."
  );

  const seHandle = page.locator(".equipment-item.is-selected .resize-handle[data-dir='se']");
  const handleBox = await seHandle.boundingBox();
  assertCondition(Boolean(handleBox), "Resize handle is not available.");
  const beforeResize = await readState(page);
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox.x + handleBox.width / 2 + 35, handleBox.y + handleBox.height / 2 + 28);
  await page.mouse.up();
  const afterResize = await readState(page);
  assertCondition(
    afterResize.selected.width > beforeResize.selected.width ||
      afterResize.selected.height > beforeResize.selected.height,
    "Equipment did not resize."
  );
  const ratioAfterResize = afterResize.selected.width / afterResize.selected.height;
  const intrinsicRatio = afterResize.selected.sourceWidth / afterResize.selected.sourceHeight;
  assertCondition(Math.abs(ratioAfterResize - intrinsicRatio) < 0.03, "Aspect ratio no longer matches the sprite source.");

  const zBefore = afterResize.selected.z;
  await page.click("#btn-forward");
  const zAfterForward = (await readState(page)).selected.z;
  assertCondition(zAfterForward >= zBefore, "Bring forward did not update z-level.");

  await page.fill("#prop-z", "1");
  await page.press("#prop-z", "Tab");
  const zAfterNumeric = (await readState(page)).selected.z;
  assertCondition(zAfterNumeric === 1, "Numeric z-level change failed.");

  await page.click("#btn-backward");
  const zAfterBackward = (await readState(page)).selected.z;
  assertCondition(zAfterBackward === 1, "Send backward should keep selected item at minimum z-level.");

  const downloadPromise = page.waitForEvent("download");
  await page.click("#btn-export-json");
  const download = await downloadPromise;
  const exportPath = path.join(args.outDir, "scene_export.json");
  await download.saveAs(exportPath);
  assertCondition(fs.existsSync(exportPath), "Exported JSON file was not saved.");
  const exported = JSON.parse(fs.readFileSync(exportPath, "utf-8"));
  assertCondition(Array.isArray(exported.equipment) && exported.equipment.length === 2, "Export JSON is invalid.");
  const moduleIds = new Set(exported.equipment.map((item) => item.moduleId));
  assertCondition(moduleIds.has("coagFloc") && moduleIds.has("chlorination"), "Export JSON missing module links.");

  const simDownloadPromise = page.waitForEvent("download");
  await page.click("#btn-export-sim");
  const simDownload = await simDownloadPromise;
  const simulatorExportPath = path.join(args.outDir, "ptar_simulator_scene.json");
  await simDownload.saveAs(simulatorExportPath);
  assertCondition(fs.existsSync(simulatorExportPath), "Simulator JSON export was not saved.");

  await page.click("#btn-delete");
  await waitForEquipmentCount(page, 1);
  await page.setInputFiles("#import-json-input", exportPath);
  await waitForEquipmentCount(page, 2);

  const finalState = await readState(page);
  fs.writeFileSync(path.join(args.outDir, "state-final.json"), JSON.stringify(finalState, null, 2));
  await page.screenshot({ path: path.join(args.outDir, "shot-final.png"), fullPage: true });

  if (consoleErrors.length > 0) {
    fs.writeFileSync(path.join(args.outDir, "errors.json"), JSON.stringify(consoleErrors, null, 2));
    throw new Error(`Browser console errors found: ${consoleErrors[0]}`);
  }

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
