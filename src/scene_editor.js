import { SIM_CONFIG, getModuleById } from "./config.js";

const WORKSPACE_WIDTH = 1000;
const WORKSPACE_HEIGHT = 650;
const MIN_SIZE = 16;
const LARGE_MOVE_STEP = 10;
const SMALL_MOVE_STEP = 1;
const RESIZE_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const MODULE_ORDERED = SIM_CONFIG.treatmentOrder
  .map((moduleId) => getModuleById(moduleId))
  .filter(Boolean);
const MODULE_NAME_TO_ID = new Map(
  MODULE_ORDERED.map((module) => [module.name.trim().toLowerCase(), module.id])
);

const state = {
  background: null,
  equipment: [],
  selectedId: null,
  drag: null,
  resize: null,
  idCounter: 1,
};

const dom = {
  workspace: document.getElementById("workspace"),
  layersList: document.getElementById("layers-list"),
  status: document.getElementById("editor-status"),
  emptyProps: document.getElementById("empty-props"),
  propsForm: document.getElementById("props-form"),

  btnLoadBg: document.getElementById("btn-load-bg"),
  btnAddEquipment: document.getElementById("btn-add-equipment"),
  btnDuplicate: document.getElementById("btn-duplicate"),
  btnDelete: document.getElementById("btn-delete"),
  btnForward: document.getElementById("btn-forward"),
  btnBackward: document.getElementById("btn-backward"),
  btnExportJson: document.getElementById("btn-export-json"),
  btnExportSim: document.getElementById("btn-export-sim"),
  btnImportJson: document.getElementById("btn-import-json"),
  btnResetSelection: document.getElementById("btn-reset-selection"),

  bgInput: document.getElementById("bg-file-input"),
  equipmentSelect: document.getElementById("equipment-module-select"),
  equipmentInput: document.getElementById("equipment-file-input"),
  importJsonInput: document.getElementById("import-json-input"),

  propModule: document.getElementById("prop-module"),
  propName: document.getElementById("prop-name"),
  propSource: document.getElementById("prop-source"),
  propX: document.getElementById("prop-x"),
  propY: document.getElementById("prop-y"),
  propWidth: document.getElementById("prop-width"),
  propHeight: document.getElementById("prop-height"),
  propZ: document.getElementById("prop-z"),
  propVisible: document.getElementById("prop-visible"),
  propLocked: document.getElementById("prop-locked"),
  propLockAspect: document.getElementById("prop-lock-aspect"),
};

const backgroundLayer = document.createElement("div");
backgroundLayer.className = "workspace-bg-layer";
const equipmentLayer = document.createElement("div");
equipmentLayer.className = "workspace-equipment-layer";
dom.workspace.appendChild(backgroundLayer);
dom.workspace.appendChild(equipmentLayer);

init();

function init() {
  dom.workspace.style.width = `${WORKSPACE_WIDTH}px`;
  dom.workspace.style.height = `${WORKSPACE_HEIGHT}px`;

  renderEquipmentSelector();
  bindUi();
  bindKeyboard();

  setStatus("Ready.");
  renderAll();

  window.render_game_to_text = renderEditorToText;
  window.advanceTime = () => {};
  window.__sceneEditor = {
    getState: getTestState,
    loadSceneData,
    exportSceneData,
  };
}

function bindUi() {
  dom.btnLoadBg.addEventListener("click", () => dom.bgInput.click());
  dom.btnAddEquipment.addEventListener("click", () => {
    const selectedModuleId = dom.equipmentSelect.value;
    if (!getModuleById(selectedModuleId)) {
      setStatus("Select a simulator equipment first.", "warn");
      return;
    }
    dom.equipmentInput.click();
  });
  dom.btnImportJson.addEventListener("click", () => dom.importJsonInput.click());

  dom.btnDuplicate.addEventListener("click", duplicateSelected);
  dom.btnDelete.addEventListener("click", deleteSelected);
  dom.btnForward.addEventListener("click", bringForward);
  dom.btnBackward.addEventListener("click", sendBackward);
  dom.btnExportJson.addEventListener("click", () => downloadJson(exportSceneData(), "ptar_scene_editor.json"));
  dom.btnExportSim.addEventListener("click", () =>
    downloadJson(exportSimulatorData(), "ptar_simulator_scene.json")
  );
  dom.btnResetSelection.addEventListener("click", () => selectEquipment(null));

  dom.bgInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await loadBackground(file);
    dom.bgInput.value = "";
  });

  dom.equipmentInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const moduleId = dom.equipmentSelect.value;
    if (!getModuleById(moduleId)) {
      setStatus("Select a simulator equipment first.", "warn");
      dom.equipmentInput.value = "";
      return;
    }
    await upsertEquipmentImage(moduleId, file);
    dom.equipmentInput.value = "";
  });

  dom.importJsonInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await importJsonFile(file);
    dom.importJsonInput.value = "";
  });

  dom.workspace.addEventListener("mousedown", (event) => {
    if (event.target === dom.workspace || event.target === backgroundLayer || event.target === equipmentLayer) {
      selectEquipment(null);
      dom.workspace.focus();
    }
  });

  dom.propsForm.addEventListener("input", onPropertiesChanged);
}

function bindKeyboard() {
  document.addEventListener("keydown", (event) => {
    const active = document.activeElement;
    const isTyping =
      active &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable);
    if (isTyping) return;

    const item = getSelectedEquipment();
    if (!item) return;

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      deleteSelected();
      return;
    }
    if (item.locked) return;

    const step = event.shiftKey ? LARGE_MOVE_STEP : SMALL_MOVE_STEP;
    let moved = false;

    if (event.key === "ArrowLeft") {
      item.x -= step;
      moved = true;
    } else if (event.key === "ArrowRight") {
      item.x += step;
      moved = true;
    } else if (event.key === "ArrowUp") {
      item.y -= step;
      moved = true;
    } else if (event.key === "ArrowDown") {
      item.y += step;
      moved = true;
    }

    if (moved) {
      event.preventDefault();
      commitItem(item);
      setStatus(`Moved "${item.name}" with keyboard.`);
      renderAll();
    }
  });
}

function renderEquipmentSelector() {
  const selected = dom.equipmentSelect.value || MODULE_ORDERED[0]?.id || "";
  const usedModuleIds = new Set(state.equipment.map((item) => item.moduleId));
  dom.equipmentSelect.innerHTML = MODULE_ORDERED.map((module) => {
    const loadedLabel = usedModuleIds.has(module.id) ? " [loaded]" : "";
    return `<option value="${module.id}">${escapeHtml(module.name)} (${module.id})${loadedLabel}</option>`;
  }).join("");
  const hasSelected = MODULE_ORDERED.some((module) => module.id === selected);
  dom.equipmentSelect.value = hasSelected ? selected : MODULE_ORDERED[0]?.id || "";
}

function onPropertiesChanged(event) {
  const item = getSelectedEquipment();
  if (!item) return;

  if (event.target === dom.propName) {
    item.name = dom.propName.value.trim() || item.name;
    renderLayers();
    return;
  }
  if (event.target === dom.propX) {
    item.x = toInt(dom.propX.value, item.x);
    commitItem(item);
  } else if (event.target === dom.propY) {
    item.y = toInt(dom.propY.value, item.y);
    commitItem(item);
  } else if (event.target === dom.propWidth) {
    const width = Math.max(MIN_SIZE, toInt(dom.propWidth.value, item.width));
    if (item.lockAspect) {
      const ratio = getAspect(item);
      item.width = width;
      item.height = Math.max(MIN_SIZE, Math.round(width / ratio));
    } else {
      item.width = width;
    }
    commitItem(item);
  } else if (event.target === dom.propHeight) {
    const height = Math.max(MIN_SIZE, toInt(dom.propHeight.value, item.height));
    if (item.lockAspect) {
      const ratio = getAspect(item);
      item.height = height;
      item.width = Math.max(MIN_SIZE, Math.round(height * ratio));
    } else {
      item.height = height;
    }
    commitItem(item);
  } else if (event.target === dom.propZ) {
    setItemZ(item.id, toInt(dom.propZ.value, item.z));
    return;
  } else if (event.target === dom.propVisible) {
    item.visible = dom.propVisible.checked;
    commitItem(item);
  } else if (event.target === dom.propLocked) {
    item.locked = dom.propLocked.checked;
    commitItem(item);
  } else if (event.target === dom.propLockAspect) {
    item.lockAspect = dom.propLockAspect.checked;
    commitItem(item);
  } else {
    return;
  }

  renderAll();
}

async function loadBackground(file) {
  try {
    const imageData = await readFileAsDataUrl(file);
    const dims = await readImageDimensions(imageData);
    state.background = {
      id: "background",
      name: file.name,
      source: file.name,
      imageData,
      width: dims.width,
      height: dims.height,
    };
    setStatus(`Background loaded: ${file.name}`);
    renderWorkspace();
    renderLayers();
  } catch (error) {
    setStatus(`Failed to load background: ${String(error.message || error)}`, "error");
  }
}

async function upsertEquipmentImage(moduleId, file) {
  const module = getModuleById(moduleId);
  if (!module) {
    setStatus(`Unknown simulator module: ${moduleId}`, "error");
    return;
  }

  try {
    const imageData = await readFileAsDataUrl(file);
    const dims = await readImageDimensions(imageData);
    const existing = state.equipment.find((item) => item.moduleId === moduleId);
    if (existing) {
      const fitted = getFittedDimensions(dims);
      existing.source = file.name;
      existing.imageData = imageData;
      existing.name = module.name;
      existing.sourceWidth = dims.width;
      existing.sourceHeight = dims.height;
      existing.width = fitted.width;
      existing.height = fitted.height;
      existing.lockAspect = true;
      selectEquipment(existing.id);
      setStatus(`Updated image for "${module.name}".`);
      renderAll();
      return;
    }

    const item = createEquipmentItem(module, file, imageData, dims, state.equipment.length);
    state.equipment.push(item);
    normalizeZLevels();
    selectEquipment(item.id);
    setStatus(`Added simulator equipment "${module.name}".`);
    renderAll();
  } catch (error) {
    setStatus(`Failed loading ${file.name}: ${String(error.message || error)}`, "warn");
  }
}

function createEquipmentItem(module, file, imageData, dims, offsetIndex) {
  const fitted = getFittedDimensions(dims);
  const offset = offsetIndex * 18;

  return {
    id: createId(),
    moduleId: module.id,
    name: module.name,
    source: file.name,
    imageData,
    sourceWidth: dims.width,
    sourceHeight: dims.height,
    x: 90 + offset,
    y: 90 + offset,
    width: fitted.width,
    height: fitted.height,
    z: state.equipment.length + 1,
    visible: true,
    locked: false,
    lockAspect: true,
  };
}

async function importJsonFile(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    loadSceneData(parsed);
    setStatus(`Imported scene: ${file.name}`);
  } catch (error) {
    setStatus(`Import failed: ${String(error.message || error)}`, "error");
  }
}

function loadSceneData(data) {
  if (!data || typeof data !== "object") {
    setStatus("Invalid scene data.", "error");
    return;
  }

  const bg = data.background && typeof data.background === "object" ? data.background : null;
  if (bg && bg.imageData) {
    state.background = {
      id: "background",
      name: bg.name || bg.source || "background",
      source: bg.source || bg.name || "background",
      imageData: bg.imageData,
      width: bg.width || WORKSPACE_WIDTH,
      height: bg.height || WORKSPACE_HEIGHT,
    };
  } else if (!bg) {
    state.background = null;
  }

  const incoming = Array.isArray(data.equipment)
    ? data.equipment
    : Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.sprites)
        ? data.sprites
        : [];

  const sanitized = incoming.map((raw, index) => sanitizeEquipment(raw, index)).filter(Boolean);
  state.equipment = sanitized.filter((item) => item.imageData && item.moduleId);

  state.selectedId = null;
  normalizeZLevels();
  renderAll();
  const skipped = incoming.length - state.equipment.length;
  if (skipped > 0) {
    setStatus(`Imported with ${skipped} item(s) skipped (missing simulator module mapping).`, "warn");
  }
}

function sanitizeEquipment(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  const moduleId = resolveModuleId(raw);
  if (!moduleId) return null;
  const module = getModuleById(moduleId);
  if (!module) return null;
  return {
    id: String(raw.id || createId()),
    moduleId,
    name: String(raw.name || module.name),
    source: String(raw.source || raw.src || "unknown"),
    imageData: raw.imageData || raw.dataUrl || "",
    sourceWidth: Math.max(1, toInt(raw.sourceWidth ?? raw.naturalWidth, toInt(raw.width, 120))),
    sourceHeight: Math.max(1, toInt(raw.sourceHeight ?? raw.naturalHeight, toInt(raw.height, 120))),
    x: toInt(raw.x, 100 + index * 10),
    y: toInt(raw.y, 100 + index * 10),
    width: Math.max(MIN_SIZE, toInt(raw.width, 120)),
    height: Math.max(MIN_SIZE, toInt(raw.height, 120)),
    z: Math.max(1, toInt(raw.zLevel ?? raw.z, index + 1)),
    visible: raw.visible !== false,
    locked: raw.locked === true,
    lockAspect: true,
  };
}

function exportSceneData() {
  const payload = {
    format: "ptar-edulab-scene-v1",
    workspace: { width: WORKSPACE_WIDTH, height: WORKSPACE_HEIGHT },
    background: state.background
      ? {
          name: state.background.name,
          source: state.background.source,
          imageData: state.background.imageData,
          width: state.background.width,
          height: state.background.height,
        }
      : null,
    equipment: getEquipmentSortedAsc().map((item) => ({
      id: item.id,
      moduleId: item.moduleId,
      sceneTarget: `module:${item.moduleId}`,
      name: item.name,
      source: item.source,
      imageData: item.imageData,
      sourceWidth: item.sourceWidth,
      sourceHeight: item.sourceHeight,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      zLevel: item.z,
      visible: item.visible,
      locked: item.locked,
    })),
  };
  window.__lastSceneExport = payload;
  return payload;
}

function exportSimulatorData() {
  const payload = {
    format: "ptar-simulator-scene-v1",
    workspace: { width: WORKSPACE_WIDTH, height: WORKSPACE_HEIGHT },
    background: state.background
      ? {
          source: state.background.source,
          name: state.background.name,
          imageData: state.background.imageData,
        }
      : null,
    sprites: getEquipmentSortedAsc().map((item) => ({
      id: item.moduleId,
      moduleId: item.moduleId,
      sceneTarget: `module:${item.moduleId}`,
      name: item.name,
      source: item.source,
      imageData: item.imageData,
      sourceWidth: item.sourceWidth,
      sourceHeight: item.sourceHeight,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      z: item.z,
      visible: item.visible,
      locked: item.locked,
    })),
  };
  window.__lastSimulatorExport = payload;
  return payload;
}

function downloadJson(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  setStatus(`Exported ${filename}`);
}

function selectEquipment(id) {
  state.selectedId = id;
  renderAll();
  if (id) {
    const row = dom.layersList.querySelector(`[data-layer-id="${id}"]`);
    if (row) row.scrollIntoView({ block: "nearest" });
  }
}

function duplicateSelected() {
  const source = getSelectedEquipment();
  if (!source) return;
  setStatus("Duplicate disabled: each simulator module can only appear once.", "warn");
}

function deleteSelected() {
  const item = getSelectedEquipment();
  if (!item) return;
  state.equipment = state.equipment.filter((entry) => entry.id !== item.id);
  state.selectedId = null;
  normalizeZLevels();
  renderAll();
  setStatus(`Deleted "${item.name}".`);
}

function bringForward() {
  const id = state.selectedId;
  if (!id) return;
  const sorted = getEquipmentSortedAsc();
  const index = sorted.findIndex((item) => item.id === id);
  if (index < 0 || index >= sorted.length - 1) return;
  [sorted[index], sorted[index + 1]] = [sorted[index + 1], sorted[index]];
  applySortedZ(sorted);
  renderAll();
}

function sendBackward() {
  const id = state.selectedId;
  if (!id) return;
  const sorted = getEquipmentSortedAsc();
  const index = sorted.findIndex((item) => item.id === id);
  if (index <= 0) return;
  [sorted[index], sorted[index - 1]] = [sorted[index - 1], sorted[index]];
  applySortedZ(sorted);
  renderAll();
}

function setItemZ(id, desiredZ) {
  const sorted = getEquipmentSortedAsc();
  const index = sorted.findIndex((item) => item.id === id);
  if (index === -1) return;

  const [item] = sorted.splice(index, 1);
  const max = sorted.length + 1;
  const nextIndex = Math.max(0, Math.min(max - 1, desiredZ - 1));
  sorted.splice(nextIndex, 0, item);
  applySortedZ(sorted);
  renderAll();
}

function normalizeZLevels() {
  const sorted = getEquipmentSortedAsc();
  applySortedZ(sorted);
}

function applySortedZ(sorted) {
  sorted.forEach((item, index) => {
    item.z = index + 1;
  });
}

function renderAll() {
  renderWorkspace();
  renderLayers();
  renderProperties();
  renderEquipmentSelector();
}

function renderWorkspace() {
  backgroundLayer.innerHTML = "";
  equipmentLayer.innerHTML = "";

  if (state.background?.imageData) {
    const img = document.createElement("img");
    img.className = "workspace-bg-image";
    img.src = state.background.imageData;
    img.alt = state.background.name || "background";
    backgroundLayer.appendChild(img);
  }

  for (const item of getEquipmentSortedAsc()) {
    const node = document.createElement("div");
    node.className = "equipment-item";
    node.dataset.equipmentId = item.id;
    node.dataset.locked = item.locked ? "true" : "false";
    if (item.id === state.selectedId) node.classList.add("is-selected");
    if (!item.visible) node.classList.add("is-hidden");
    node.style.left = `${item.x}px`;
    node.style.top = `${item.y}px`;
    node.style.width = `${item.width}px`;
    node.style.height = `${item.height}px`;
    node.style.zIndex = String(item.z + 20);

    const image = document.createElement("img");
    image.src = item.imageData;
    image.alt = item.name;
    node.appendChild(image);

    const overlay = document.createElement("div");
    overlay.className = "equipment-preview-overlay";
    overlay.textContent = item.name;
    node.appendChild(overlay);

    if (item.id === state.selectedId && !item.locked && item.visible) {
      for (const dir of RESIZE_HANDLES) {
        const handle = document.createElement("div");
        handle.className = "resize-handle";
        handle.dataset.dir = dir;
        node.appendChild(handle);
      }
    }

    node.addEventListener("mousedown", (event) => onEquipmentPointerDown(event, item.id));
    equipmentLayer.appendChild(node);
  }
}

function renderLayers() {
  dom.layersList.innerHTML = "";

  const bgRow = document.createElement("div");
  bgRow.className = "layer-row";
  bgRow.innerHTML = `
    <div class="layer-main">
      <div class="layer-name">Background</div>
      <div class="layer-meta">${state.background ? state.background.name : "No background loaded"}</div>
    </div>
    <div class="layer-controls">
      <span>fixed</span>
    </div>
    <div></div>
  `;
  dom.layersList.appendChild(bgRow);

  const desc = [...getEquipmentSortedAsc()].reverse();
  for (const item of desc) {
    const row = document.createElement("div");
    row.className = "layer-row";
    if (item.id === state.selectedId) row.classList.add("is-selected");
    row.dataset.layerId = item.id;
    row.innerHTML = `
      <div class="layer-main">
        <button class="layer-name" data-action="select" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</button>
        <div class="layer-meta">module:${item.moduleId} | z:${item.z} ${item.visible ? "" : " hidden"} ${item.locked ? " locked" : ""}</div>
      </div>
      <div class="layer-controls">
        <button class="icon-btn" data-action="toggle-visible">${item.visible ? "Vis" : "Hid"}</button>
        <button class="icon-btn" data-action="toggle-lock">${item.locked ? "Lck" : "Unl"}</button>
      </div>
      <div class="layer-controls">
        <input type="number" min="1" value="${item.z}" data-action="z-input" />
        <button class="icon-btn" data-action="up">+</button>
        <button class="icon-btn" data-action="down">-</button>
      </div>
    `;

    row.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const action = target.dataset.action;
      if (!action) return;

      if (action === "select") {
        selectEquipment(item.id);
      } else if (action === "toggle-visible") {
        item.visible = !item.visible;
        if (!item.visible && state.selectedId === item.id) {
          setStatus(`"${item.name}" hidden.`);
        }
        commitItem(item);
        renderAll();
      } else if (action === "toggle-lock") {
        item.locked = !item.locked;
        commitItem(item);
        renderAll();
      } else if (action === "up") {
        selectEquipment(item.id);
        bringForward();
      } else if (action === "down") {
        selectEquipment(item.id);
        sendBackward();
      }
    });

    const zInput = row.querySelector("input[data-action='z-input']");
    if (zInput) {
      zInput.addEventListener("change", (event) => {
        const value = toInt(event.target.value, item.z);
        setItemZ(item.id, value);
      });
      zInput.addEventListener("click", (event) => event.stopPropagation());
    }

    row.addEventListener("mousedown", () => selectEquipment(item.id));
    dom.layersList.appendChild(row);
  }
}

function renderProperties() {
  const item = getSelectedEquipment();
  if (!item) {
    dom.emptyProps.classList.remove("hidden");
    dom.propsForm.classList.add("hidden");
    return;
  }

  dom.emptyProps.classList.add("hidden");
  dom.propsForm.classList.remove("hidden");

  dom.propModule.value = item.moduleId;
  dom.propName.value = item.name;
  dom.propSource.value = item.source;
  dom.propX.value = String(item.x);
  dom.propY.value = String(item.y);
  dom.propWidth.value = String(item.width);
  dom.propHeight.value = String(item.height);
  dom.propZ.value = String(item.z);
  dom.propVisible.checked = item.visible;
  dom.propLocked.checked = item.locked;
  dom.propLockAspect.checked = true;
  dom.propLockAspect.disabled = true;
}

function onEquipmentPointerDown(event, id) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  dom.workspace.focus();

  const item = getEquipmentById(id);
  if (!item) return;
  selectEquipment(id);

  if (item.locked || !item.visible) return;

  const target = event.target;
  if (target instanceof HTMLElement && target.classList.contains("resize-handle")) {
    startResize(target.dataset.dir || "se", item, event);
    return;
  }

  startDrag(item, event);
}

function startDrag(item, event) {
  const point = getWorkspacePoint(event);
  state.drag = {
    id: item.id,
    startX: point.x,
    startY: point.y,
    initialX: item.x,
    initialY: item.y,
  };
  attachPointerHandlers();
}

function startResize(dir, item, event) {
  const point = getWorkspacePoint(event);
  state.resize = {
    id: item.id,
    dir,
    startX: point.x,
    startY: point.y,
    initialX: item.x,
    initialY: item.y,
    initialWidth: item.width,
    initialHeight: item.height,
    aspect: getAspect(item),
  };
  attachPointerHandlers();
}

function attachPointerHandlers() {
  document.addEventListener("mousemove", onPointerMove);
  document.addEventListener("mouseup", onPointerUp);
}

function detachPointerHandlers() {
  document.removeEventListener("mousemove", onPointerMove);
  document.removeEventListener("mouseup", onPointerUp);
}

function onPointerMove(event) {
  if (!state.drag && !state.resize) return;
  const point = getWorkspacePoint(event);

  if (state.drag) {
    const item = getEquipmentById(state.drag.id);
    if (!item) return;
    item.x = Math.round(state.drag.initialX + (point.x - state.drag.startX));
    item.y = Math.round(state.drag.initialY + (point.y - state.drag.startY));
    commitItem(item);
    renderAll();
    return;
  }

  if (state.resize) {
    const item = getEquipmentById(state.resize.id);
    if (!item) return;
    applyResizeToItem(item, point);
    commitItem(item);
    renderAll();
  }
}

function onPointerUp() {
  if (state.drag || state.resize) {
    const item = getSelectedEquipment();
    if (item) setStatus(`Updated "${item.name}".`);
  }
  state.drag = null;
  state.resize = null;
  detachPointerHandlers();
}

function applyResizeToItem(item, point) {
  const dx = point.x - state.resize.startX;
  const dy = point.y - state.resize.startY;

  let nextX = state.resize.initialX;
  let nextY = state.resize.initialY;
  let nextWidth = state.resize.initialWidth;
  let nextHeight = state.resize.initialHeight;

  const dir = state.resize.dir;
  const rightAnchor = state.resize.initialX + state.resize.initialWidth;
  const bottomAnchor = state.resize.initialY + state.resize.initialHeight;

  if (dir.includes("e")) nextWidth = state.resize.initialWidth + dx;
  if (dir.includes("s")) nextHeight = state.resize.initialHeight + dy;
  if (dir.includes("w")) {
    nextWidth = state.resize.initialWidth - dx;
    nextX = state.resize.initialX + dx;
  }
  if (dir.includes("n")) {
    nextHeight = state.resize.initialHeight - dy;
    nextY = state.resize.initialY + dy;
  }

  nextWidth = Math.max(MIN_SIZE, Math.round(nextWidth));
  nextHeight = Math.max(MIN_SIZE, Math.round(nextHeight));

  if (item.lockAspect) {
    const aspect = state.resize.aspect;
    if (dir === "n" || dir === "s") {
      nextWidth = Math.max(MIN_SIZE, Math.round(nextHeight * aspect));
      nextX = Math.round(state.resize.initialX + (state.resize.initialWidth - nextWidth) / 2);
    } else {
      nextHeight = Math.max(MIN_SIZE, Math.round(nextWidth / aspect));
      if (dir.includes("n")) {
        nextY = Math.round(bottomAnchor - nextHeight);
      } else if (dir.includes("s")) {
        nextY = state.resize.initialY;
      } else {
        nextY = Math.round(state.resize.initialY + (state.resize.initialHeight - nextHeight) / 2);
      }
      if (dir.includes("w")) {
        nextX = Math.round(rightAnchor - nextWidth);
      }
    }
  }

  if (dir.includes("w")) {
    nextX = Math.round(rightAnchor - nextWidth);
  }
  if (dir.includes("n")) {
    nextY = Math.round(bottomAnchor - nextHeight);
  }

  item.x = nextX;
  item.y = nextY;
  item.width = nextWidth;
  item.height = nextHeight;
}

function getWorkspacePoint(event) {
  const rect = dom.workspace.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

function getSelectedEquipment() {
  if (!state.selectedId) return null;
  return state.equipment.find((item) => item.id === state.selectedId) || null;
}

function getEquipmentById(id) {
  return state.equipment.find((item) => item.id === id) || null;
}

function getEquipmentSortedAsc() {
  return [...state.equipment].sort((a, b) => a.z - b.z);
}

function commitItem(item) {
  item.x = Math.round(item.x);
  item.y = Math.round(item.y);
  item.width = Math.max(MIN_SIZE, Math.round(item.width));
  item.height = Math.max(MIN_SIZE, Math.round(item.height));
}

function createId() {
  const id = `eq-${Date.now()}-${state.idCounter}`;
  state.idCounter += 1;
  return id;
}

function getAspect(item) {
  const width = Math.max(1, item.sourceWidth || item.width);
  const height = Math.max(1, item.sourceHeight || item.height);
  return Math.max(0.01, width / height);
}

function getFittedDimensions(dims) {
  const ratioW = Math.max(1, dims.width);
  const ratioH = Math.max(1, dims.height);
  const maxW = 220;
  const maxH = 170;
  const scale = Math.min(1, maxW / ratioW, maxH / ratioH);
  return {
    width: Math.max(MIN_SIZE, Math.round(ratioW * scale)),
    height: Math.max(MIN_SIZE, Math.round(ratioH * scale)),
  };
}

function resolveModuleId(raw) {
  const fromModuleId = String(raw.moduleId || "").trim();
  if (fromModuleId && getModuleById(fromModuleId)) return fromModuleId;

  const fromSceneTarget = String(raw.sceneTarget || "").trim();
  if (fromSceneTarget.startsWith("module:")) {
    const targetId = fromSceneTarget.slice("module:".length).trim();
    if (targetId && getModuleById(targetId)) return targetId;
  }

  const fromId = String(raw.id || "").trim();
  if (fromId && getModuleById(fromId)) return fromId;

  const fromName = String(raw.name || "").trim().toLowerCase();
  if (fromName) {
    const mapped = MODULE_NAME_TO_ID.get(fromName);
    if (mapped && getModuleById(mapped)) return mapped;
  }
  return "";
}

function toInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function setStatus(message, type = "") {
  dom.status.textContent = message;
  dom.status.classList.remove("status-warn", "status-error");
  if (type === "warn") dom.status.classList.add("status-warn");
  if (type === "error") dom.status.classList.add("status-error");
}

async function readFileAsDataUrl(file) {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Unable to read file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function readImageDimensions(src) {
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error("Image decode failed"));
    img.src = src;
  });
}

function getTestState() {
  const selected = getSelectedEquipment();
  return {
    mode: "scene-editor",
    workspace: { width: WORKSPACE_WIDTH, height: WORKSPACE_HEIGHT },
    hasBackground: Boolean(state.background),
    backgroundName: state.background?.name || null,
    equipmentCount: state.equipment.length,
    selectedId: selected?.id || null,
    selectedName: selected?.name || null,
    selectedModuleId: selected?.moduleId || null,
    selected: selected
      ? {
          moduleId: selected.moduleId,
          x: selected.x,
          y: selected.y,
          width: selected.width,
          height: selected.height,
          sourceWidth: selected.sourceWidth,
          sourceHeight: selected.sourceHeight,
          z: selected.z,
          visible: selected.visible,
          locked: selected.locked,
        }
      : null,
    zOrder: getEquipmentSortedAsc().map((item) => ({
      id: item.id,
      moduleId: item.moduleId,
      name: item.name,
      z: item.z,
    })),
  };
}

function renderEditorToText() {
  return JSON.stringify(getTestState(), null, 2);
}
