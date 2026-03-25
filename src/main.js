import { SIM_CONFIG, getModuleById } from "./config.js";
import {
  addModule,
  createInitialState,
  evaluateChlorDose,
  evaluateCoagDose,
  exportHistoryToCSV,
  getCurrentWeekSnapshot,
  getEconomicEfficiency,
  getModuleOperationSnapshot,
  impactLabel,
  isSimulationComplete,
  prepareWeek,
  removeModule,
  runWeek
} from "./simulation.js";

const MODULE_SCENE_POS = {
  screens: { x: 10, y: 66 },
  grit: { x: 21, y: 60 },
  equalization: { x: 33, y: 54 },
  primarySed: { x: 24, y: 46 },
  activatedSludge: { x: 41, y: 42 },
  trickling: { x: 54, y: 48 },
  aeratedLagoon: { x: 46, y: 56 },
  coagFloc: { x: 58, y: 39 },
  rapidFilter: { x: 70, y: 44 },
  npRemoval: { x: 61, y: 54 },
  chlorination: { x: 74, y: 57 },
  uv: { x: 83, y: 49 }
};
const SIMULATOR_SCENE_URL = "./output/scene-editor/ptar_simulator_scene.json";
const DEFAULT_SCENE_WORKSPACE = { width: 1000, height: 650 };

const els = {
  screens: {
    start: document.getElementById("screen-start"),
    operate: document.getElementById("screen-operate"),
    final: document.getElementById("screen-final")
  },
  startBudget: document.getElementById("start-budget"),
  startNorm: document.getElementById("start-norm"),
  btnStartBuild: document.getElementById("btn-start-build"),
  metricWeek: document.getElementById("metric-week"),
  metricEvent: document.getElementById("metric-event"),
  metricCompliance: document.getElementById("metric-compliance"),
  metricImpact: document.getElementById("metric-impact"),
  metricCost: document.getElementById("metric-cost"),
  sceneViewport: document.getElementById("scene-viewport"),
  isoScene: document.getElementById("iso-scene"),
  isoSceneBg: document.getElementById("iso-scene-bg"),
  isoModulesLayer: document.getElementById("iso-modules-layer"),
  riverHotspot: document.getElementById("river-hotspot"),
  actionPanel: document.getElementById("action-panel"),
  modalBackdrop: document.getElementById("modal-backdrop"),
  modalContent: document.getElementById("modal-content"),
  finalSummary: document.getElementById("final-summary"),
  finalTableBody: document.getElementById("final-table-body"),
  btnRestart: document.getElementById("btn-restart")
};

let state = createInitialState();
let modalMode = null;
const ui = {
  activeContextView: "summary",
  lastNonDetailView: "summary",
  selectedModuleId: null,
  selectedSceneTarget: null,
  testMode: false
};
const sceneLayout = {
  status: "loading",
  workspace: { ...DEFAULT_SCENE_WORKSPACE },
  backgroundImageData: "",
  spritesByModule: new Map(),
  error: ""
};
let storeWindowRef = null;
const infoWindowRefs = new Map();
const VIEW_WINDOW_TITLES = {
  parameters: "Parametros",
  maintenance: "Mantenimiento",
  chemicals: "Quimicos",
  summary: "Resumen operativo",
  coagLab: "Laboratorio de coagulacion",
  chlorLab: "Laboratorio de cloracion",
  export: "Exportar resultados",
  glossary: "Glosario",
  moduleDetail: "Detalle del equipo",
  riverImpact: "Impacto ambiental"
};

function fmtMoney(value) {
  const rounded = Math.round(value);
  return `$${rounded.toLocaleString("es-CO")}`;
}

function fmtValue(key, value) {
  if (value === null || value === undefined) return "-";
  if (key === "ph") return Number(value).toFixed(2);
  if (key === "eColi") return Math.round(value).toExponential(2);
  return Number(value).toFixed(1);
}

function toFiniteNumber(value, fallback) {
  const parsed = Number(value);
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

function parseModuleIdFromSceneTarget(sceneTarget) {
  const target = String(sceneTarget || "").trim();
  if (!target.startsWith("module:")) return "";
  const moduleId = target.slice("module:".length).trim();
  return getModuleById(moduleId) ? moduleId : "";
}

function normalizeSceneSprite(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  const moduleId =
    String(raw.moduleId || "").trim() ||
    parseModuleIdFromSceneTarget(raw.sceneTarget) ||
    (getModuleById(String(raw.id || "").trim()) ? String(raw.id || "").trim() : "");
  if (!moduleId || !getModuleById(moduleId)) return null;

  return {
    moduleId,
    name: String(raw.name || getModuleById(moduleId).name),
    imageData: typeof raw.imageData === "string" ? raw.imageData : "",
    visible: raw.visible !== false,
    x: toFiniteNumber(raw.x, 0),
    y: toFiniteNumber(raw.y, 0),
    width: Math.max(1, toFiniteNumber(raw.width, 120)),
    height: Math.max(1, toFiniteNumber(raw.height, 90)),
    z: Math.max(1, Math.round(toFiniteNumber(raw.z, index + 1)))
  };
}

function applySceneBackground() {
  if (!els.isoScene || !els.isoSceneBg) return;
  els.isoScene.style.aspectRatio = `${sceneLayout.workspace.width} / ${sceneLayout.workspace.height}`;
  fitSceneToViewport();
  if (sceneLayout.backgroundImageData) {
    els.isoSceneBg.src = sceneLayout.backgroundImageData;
    els.isoScene.classList.add("has-custom-scene");
    return;
  }
  els.isoSceneBg.removeAttribute("src");
  els.isoScene.classList.remove("has-custom-scene");
}

function fitSceneToViewport() {
  if (!els.sceneViewport || !els.isoScene) return;

  const availableWidth = Math.max(1, els.sceneViewport.clientWidth);
  const availableHeight = Math.max(1, els.sceneViewport.clientHeight);
  const workspaceWidth = Math.max(1, sceneLayout.workspace.width || DEFAULT_SCENE_WORKSPACE.width);
  const workspaceHeight = Math.max(1, sceneLayout.workspace.height || DEFAULT_SCENE_WORKSPACE.height);
  const ratio = workspaceWidth / workspaceHeight;

  let width = availableWidth;
  let height = width / ratio;

  if (height > availableHeight) {
    height = availableHeight;
    width = height * ratio;
  }

  const scale = Math.max(0.34, Math.min(1.35, width / workspaceWidth));
  els.isoScene.style.width = `${width}px`;
  els.isoScene.style.height = `${height}px`;
  els.isoScene.style.setProperty("--scene-scale", String(scale));
}

function applySimulatorSceneLayout(data) {
  const workspaceWidth = Math.max(1, Math.round(toFiniteNumber(data?.workspace?.width, DEFAULT_SCENE_WORKSPACE.width)));
  const workspaceHeight = Math.max(1, Math.round(toFiniteNumber(data?.workspace?.height, DEFAULT_SCENE_WORKSPACE.height)));
  const spritesRaw = Array.isArray(data?.sprites) ? data.sprites : [];
  const normalized = spritesRaw
    .map((sprite, index) => normalizeSceneSprite(sprite, index))
    .filter((sprite) => sprite && sprite.visible)
    .sort((a, b) => a.z - b.z);
  const byModule = new Map();
  for (const sprite of normalized) {
    byModule.set(sprite.moduleId, sprite);
  }

  sceneLayout.workspace = { width: workspaceWidth, height: workspaceHeight };
  sceneLayout.backgroundImageData =
    typeof data?.background?.imageData === "string" ? data.background.imageData : "";
  sceneLayout.spritesByModule = byModule;
  applySceneBackground();
}

async function loadSimulatorSceneLayout() {
  sceneLayout.status = "loading";
  sceneLayout.error = "";
  try {
    const response = await fetch(SIMULATOR_SCENE_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = await response.json();
    const format = String(parsed?.format || "");
    if (format && format !== "ptar-simulator-scene-v1") {
      throw new Error(`Unsupported scene format: ${format}`);
    }
    applySimulatorSceneLayout(parsed);
    sceneLayout.status = "ready";
  } catch (error) {
    sceneLayout.status = "fallback";
    sceneLayout.error = String(error?.message || error);
    sceneLayout.workspace = { ...DEFAULT_SCENE_WORKSPACE };
    sceneLayout.backgroundImageData = "";
    sceneLayout.spritesByModule = new Map();
    applySceneBackground();
    console.warn(`[scene-layout] Using default simulator scene. ${sceneLayout.error}`);
  }
  renderAll();
}

function setContextView(view, options = {}) {
  if (view !== "moduleDetail" && view !== "riverImpact") {
    ui.lastNonDetailView = view;
  }
  ui.activeContextView = view;
  if (options.moduleId !== undefined) ui.selectedModuleId = options.moduleId;
  if (options.sceneTarget !== undefined) ui.selectedSceneTarget = options.sceneTarget;
  renderOperateUI();
}

function showScreen(screen) {
  if (screen !== "operate" && isStoreWindowOpen()) {
    storeWindowRef.close();
    storeWindowRef = null;
  }
  if (screen !== "operate") {
    closeAllInfoWindows();
  }
  for (const [name, node] of Object.entries(els.screens)) {
    node.classList.toggle("active", name === screen);
  }
  state.screen = screen;
  document.body.classList.toggle("operate-mode", screen === "operate");
  fitSceneToViewport();
}

function getInstalledOrdered() {
  return SIM_CONFIG.treatmentOrder.filter((id) => state.installedModules.includes(id));
}

function getModuleWarnings(moduleId) {
  const warnings = [];
  const snapshot = getModuleOperationSnapshot(state, moduleId);
  const flags = snapshot?.warnings;

  if (flags?.healthLow) warnings.push("Salud baja");
  if (flags?.organicOverload) warnings.push("Sobrecarga organica");
  if (flags?.turbidityOverload || flags?.cloggingEvent) warnings.push("Riesgo de colmatacion");
  if (flags?.powerEvent) {
    warnings.push("Evento electrico");
  }
  return warnings;
}

function buildEqualizationInsightBox() {
  const pending = state.pendingWeek;
  if (!pending?.equalizationApplied || !pending.rawInfluent || !pending.equalizationSummary) return "";

  const metrics = [
    { key: "ph", label: "pH", unit: "" },
    { key: "dbo", label: "DBO", unit: "mg/L" },
    { key: "sst", label: "SST", unit: "mg/L" },
    { key: "turbidity", label: "Turbidez", unit: "NTU" }
  ];

  const items = metrics
    .map(({ key, label, unit }) => {
      const raw = pending.rawInfluent[key];
      const equalized = pending.influent[key];
      return `
        <div class="eq-metric">
          <strong>${label}</strong>
          <span>${fmtValue(key, raw)} ${unit} -> ${fmtValue(key, equalized)} ${unit}</span>
        </div>
      `;
    })
    .join("");

  return `
    <div class="context-box equalization-box">
      <strong>Ecualizacion activa</strong>
      <div>${pending.equalizationNote}</div>
      <div class="eq-metric-grid">${items}</div>
      <div class="eq-support-note">Proteccion adicional: -${SIM_CONFIG.equalization.downstreamWearReduction} punto de desgaste semanal en sedimentacion, biologicos y filtracion.</div>
    </div>
  `;
}

function buildNormativeSummary() {
  const mode = SIM_CONFIG.normativeModes[state.normativeMode];
  const limits = mode.limits;
  return `
    <div class="context-box">
      <strong>Norma ${mode.name}</strong>
      <div>pH: ${limits.ph[0]}-${limits.ph[1]}</div>
      <div>DBO <= ${limits.dbo} mg/L | SST <= ${limits.sst} mg/L</div>
      <div>Turbidez <= ${limits.turbidity} NTU</div>
      <div>N <= ${limits.nTotal} mg/L | P <= ${limits.pTotal} mg/L | E. coli <= ${limits.eColi.toExponential(1)}</div>
    </div>
  `;
}

function getSummaryCriticalParameter() {
  const pending = state.pendingWeek?.influent || SIM_CONFIG.influentBase;
  const limits = SIM_CONFIG.normativeModes[state.normativeMode].limits;
  let selected = { label: "N/A", pressure: 0 };

  for (const parameter of SIM_CONFIG.parameters) {
    const key = parameter.key;
    let pressure = 0;
    if (key === "ph") {
      const [min, max] = limits.ph;
      if (pending.ph < min) pressure = (min - pending.ph) / min;
      if (pending.ph > max) pressure = (pending.ph - max) / max;
    } else {
      pressure = pending[key] / limits[key];
    }
    if (pressure > selected.pressure) selected = { label: parameter.label, pressure };
  }
  return selected;
}

function contextViewParameters() {
  const snapshot = getCurrentWeekSnapshot(state);
  const pending = snapshot.pending;
  const last = state.history[state.history.length - 1] || null;

  const rows = SIM_CONFIG.parameters
    .map((parameter) => {
      const key = parameter.key;
      const infl = pending?.influent?.[key];
      const efl = last?.effluent?.[key];
      const compliance = last?.compliance?.[key];
      const statusHtml =
        compliance === undefined
          ? "<span class='status-pill pending'>Pendiente</span>"
          : `<span class='status-pill ${compliance ? "good" : "bad"}'>${compliance ? "Cumple" : "No"}</span>`;
      return `
        <tr>
          <td>${parameter.label}</td>
          <td>${fmtValue(key, infl)} ${parameter.unit}</td>
          <td>${efl !== undefined ? `${fmtValue(key, efl)} ${parameter.unit}` : "Pendiente"}</td>
          <td>${statusHtml}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <h3 class="context-title">Parameters</h3>
    <p class="context-note">Comparativo de entrada de planta, afluente ecualizado y efluente con cumplimiento normativo.</p>
    ${buildEqualizationInsightBox()}
    ${buildNormativeSummary()}
    <table class="quality-table">
      <thead>
        <tr><th>Parametro</th><th>${pending?.equalizationApplied ? "Afluente ecualizado" : "Influyente"}</th><th>Efluente</th><th>Estado</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function contextViewMaintenance() {
  const installed = getInstalledOrdered();

  if (!installed.length) {
    return `
      <h3 class="context-title">Maintenance</h3>
      <p class="context-note">No hay unidades instaladas. Abra Equipment store para construir la PTAR.</p>
    `;
  }

  const items = installed
    .map((moduleId) => {
      const module = getModuleById(moduleId);
      const health = Math.round(state.moduleHealth[moduleId] ?? 100);
      const selected = state.pendingMaintenance[moduleId] || "none";
      const warnings = getModuleWarnings(moduleId);
      const maintenanceOptions = Object.entries(SIM_CONFIG.maintenance)
        .map(
          ([key, cfg]) => `<option value="${key}" ${key === selected ? "selected" : ""}>${cfg.label}</option>`
        )
        .join("");
      return `
        <article class="context-item">
          <h4>${module.name}</h4>
          <p>Estado: <strong>${health}%</strong>${warnings.length ? ` | Alerta: ${warnings.join(", ")}` : ""}</p>
          <label>Accion semanal
            <select class="maintenance-select" data-maint-module="${moduleId}">
              ${maintenanceOptions}
            </select>
          </label>
        </article>
      `;
    })
    .join("");

  return `
    <h3 class="context-title">Maintenance</h3>
    <p class="context-note">Ajuste mantenimiento por unidad. Penalizaciones aplican con salud baja.</p>
    <div class="context-list">${items}</div>
  `;
}

function contextViewChemicals() {
  const pending = state.pendingWeek?.influent || SIM_CONFIG.influentBase;
  const reference = state.history[state.history.length - 1]?.effluent || pending;
  const coag = evaluateCoagDose(state.weeklySettings.coagDose, pending.turbidity);
  const chlor = evaluateChlorDose(state.weeklySettings.chlorDose, reference.turbidity, reference.dbo);

  return `
    <h3 class="context-title">Chemicals</h3>
    <p class="context-note">Dosis activas y efecto esperado para la semana en curso.</p>
    <div class="context-box">
      <div>Coagulante: <strong>${state.weeklySettings.coagDose} mg/L</strong></div>
      <div>Remocion estimada turbidez: ${coag.removal}% | Costo: ${fmtMoney(coag.cost)}</div>
    </div>
    <div class="context-box">
      <div>Cloro: <strong>${state.weeklySettings.chlorDose} mg/L</strong></div>
      <div>Reduccion estimada E. coli: ${chlor.reduction}% | Costo: ${fmtMoney(chlor.cost)}</div>
    </div>
    <div class="context-list">
      <button class="btn" data-open-lab="coag">Abrir laboratorio de coagulacion</button>
      <button class="btn" data-open-lab="chlor">Abrir laboratorio de cloracion</button>
    </div>
  `;
}

function contextViewSummary() {
  const critical = getSummaryCriticalParameter();
  const installed = getInstalledOrdered();
  const stressed = installed
    .filter((moduleId) => getModuleWarnings(moduleId).length > 0)
    .map((moduleId) => getModuleById(moduleId).name);

  const recentLogs = state.logs.slice(0, 8).map((line) => `<div class="context-item"><p>${line}</p></div>`).join("");
  const eventName = state.pendingWeek?.eventName || "Sin evento";

  return `
    <h3 class="context-title">Operation summary</h3>
    <div class="context-box">
      <div>Evento actual: <strong>${eventName}</strong></div>
      <div>Parametro critico: <strong>${critical.label}</strong></div>
      <div>Unidades estresadas: <strong>${stressed.length ? stressed.join(", ") : "Ninguna"}</strong></div>
      <div>Costo acumulado: <strong>${fmtMoney(state.costs.total)}</strong> | Impacto: <strong>${state.impactScore} (${impactLabel(state.impactScore)})</strong></div>
    </div>
    ${buildEqualizationInsightBox()}
    <p class="context-note">Bitacora didactica e interpretacion semanal.</p>
    <div class="context-list">${recentLogs}</div>
  `;
}

function contextViewCoagLab() {
  return `
    <h3 class="context-title">Coagulation lab</h3>
    <p class="context-note">Prueba de jarras para ajustar dosis y controlar turbidez/SST.</p>
    <div class="context-box">
      <div>Dosis actual: <strong>${state.weeklySettings.coagDose} mg/L</strong></div>
      <div>Abra el modal para comparar vasos y costos.</div>
    </div>
    <button class="btn" data-open-lab="coag">Abrir jar test</button>
  `;
}

function contextViewChlorLab() {
  return `
    <h3 class="context-title">Chlorination lab</h3>
    <p class="context-note">Ajuste de desinfeccion segun turbidez y DBO residual.</p>
    <div class="context-box">
      <div>Dosis actual: <strong>${state.weeklySettings.chlorDose} mg/L</strong></div>
      <div>Abra el modal para seleccionar dosis de cloro.</div>
    </div>
    <button class="btn" data-open-lab="chlor">Abrir prueba de cloro</button>
  `;
}

function contextViewStore() {
  return `
    <h3 class="context-title">Equipment store</h3>
    <p class="context-note">Las fichas del store ahora se abren en una ventana aparte.</p>
    <div class="context-box">
      <div>Use el boton de abajo para abrir o traer al frente la ventana del inventario.</div>
    </div>
    <button class="btn" type="button" data-open-store-window="1">Abrir equipment store</button>
  `;
}

function contextViewExport() {
  return `
    <h3 class="context-title">Export CSV</h3>
    <p class="context-note">Descargue resultados semanales para analisis externo.</p>
    <div class="context-box">
      <div>Semanas simuladas: <strong>${state.history.length}</strong></div>
      <div>Costo acumulado: <strong>${fmtMoney(state.costs.total)}</strong></div>
      <div>Semanas en cumplimiento: <strong>${state.complianceWeeks}</strong></div>
    </div>
    <button class="btn" data-export-csv="1">Exportar resultados CSV</button>
  `;
}

function contextViewGlossary() {
  const items = SIM_CONFIG.glossary
    .map(([term, desc]) => `<article class="context-item"><h4>${term}</h4><p>${desc}</p></article>`)
    .join("");
  return `
    <h3 class="context-title">Glossary / Help</h3>
    <p class="context-note">Conceptos clave para interpretar la operacion de la PTAR.</p>
    <div class="context-list">${items}</div>
  `;
}

function contextViewModuleDetail(includeBackButton = true) {
  const moduleId = ui.selectedModuleId;
  const module = moduleId ? getModuleById(moduleId) : null;
  if (!module) {
    return `
      <h3 class="context-title">Selected module detail</h3>
      <p class="context-note">Seleccione una unidad en la escena isometrica.</p>
      ${includeBackButton ? '<button class="btn" data-back-last="1">Volver</button>' : ""}
    `;
  }

  const health = Math.round(state.moduleHealth[moduleId] ?? 100);
  const warnings = getModuleWarnings(moduleId);
  const operationSnapshot = getModuleOperationSnapshot(state, moduleId);
  const effects = Object.entries(module.effects || {})
    .map(([key, val]) => `${SIM_CONFIG.parameters.find((p) => p.key === key)?.label || key}: -${Math.round(val * 100)}%`)
    .join(" | ");
  const selectedMaintenance = SIM_CONFIG.maintenance[state.pendingMaintenance[moduleId] || "none"].label;
  const degradationText = operationSnapshot ? `${operationSnapshot.projectedDegradation} pt/semana` : "N/A";
  const wearSupport = operationSnapshot?.wearProtection
    ? ` | Proteccion por ecualizacion: -${SIM_CONFIG.equalization.downstreamWearReduction} pt desgaste`
    : "";
  const equalizationDetail =
    module.id === "equalization" && state.pendingWeek?.equalizationApplied ? buildEqualizationInsightBox() : "";

  return `
    <h3 class="context-title">Selected module detail</h3>
    <div class="context-box">
      <div><strong>${module.name}</strong> (${module.stage})</div>
      <div>Estado actual: <strong>${health}%</strong></div>
      <div>Mantenimiento programado: <strong>${selectedMaintenance}</strong></div>
      <div>Efectos: ${effects || "Sin remociones directas"}</div>
      <div>Desgaste proyectado: <strong>${degradationText}</strong>${wearSupport}</div>
      <div>Alertas: ${warnings.length ? warnings.join(", ") : "Sin alertas"}</div>
    </div>
    ${equalizationDetail}
    ${includeBackButton ? '<button class="btn" data-back-last="1">Volver al panel anterior</button>' : ""}
  `;
}

function contextViewRiverImpact() {
  const last = state.history[state.history.length - 1];
  return `
    <h3 class="context-title">Environmental impact</h3>
    <div class="context-box">
      <div>Impacto acumulado: <strong>${state.impactScore}</strong> (${impactLabel(state.impactScore)})</div>
      <div>Evento de referencia: <strong>${state.pendingWeek?.eventName || last?.event || "Sin evento"}</strong></div>
      <div>Ultimo delta de impacto: <strong>${last ? last.impactDelta : 0}</strong></div>
    </div>
    <p class="context-note">Seleccione Parameters para revisar el detalle de cumplimiento por parametro.</p>
    <button class="btn" data-back-last="1">Volver al panel anterior</button>
  `;
}

function getContextViewHtml(view) {
  let html = "";
  if (view === "parameters") html = contextViewParameters();
  else if (view === "maintenance") html = contextViewMaintenance();
  else if (view === "chemicals") html = contextViewChemicals();
  else if (view === "summary") html = contextViewSummary();
  else if (view === "coagLab") html = contextViewCoagLab();
  else if (view === "chlorLab") html = contextViewChlorLab();
  else if (view === "store") html = contextViewStore();
  else if (view === "export") html = contextViewExport();
  else if (view === "glossary") html = contextViewGlossary();
  else if (view === "moduleDetail") html = contextViewModuleDetail();
  else if (view === "riverImpact") html = contextViewRiverImpact();
  return html;
}

function getInfoWindowDocument(view) {
  const title = VIEW_WINDOW_TITLES[view] || "Panel informativo";
  return `
    <!DOCTYPE html>
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>PTAR EduLab - ${title}</title>
        <style>
          :root {
            color-scheme: light;
            --bg: #eef5f9;
            --panel: #ffffff;
            --line: #b9d2df;
            --ink: #143950;
            --muted: #5c7a8e;
            --accent: #1476a6;
            --accent-strong: #0c5a80;
            --danger: #a74232;
            --ok: #1f8e5a;
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: "Segoe UI", Tahoma, Arial, sans-serif;
            background:
              radial-gradient(circle at top, rgba(255, 255, 255, 0.92), transparent 34%),
              linear-gradient(180deg, #f3f9fc, var(--bg));
            color: var(--ink);
          }
          main {
            max-width: 980px;
            margin: 0 auto;
            padding: 20px;
          }
          header {
            margin-bottom: 14px;
            padding: 18px;
            border: 1px solid var(--line);
            border-radius: 16px;
            background: rgba(255, 255, 255, 0.92);
          }
          h1 {
            margin: 0 0 6px;
            font-size: 1.35rem;
          }
          header p {
            margin: 0;
            color: var(--muted);
          }
          .context-title {
            margin: 0 0 8px;
            font-size: 1rem;
          }
          .context-note {
            margin: 0 0 8px;
            color: var(--muted);
            font-size: 0.9rem;
          }
          .context-box {
            border: 1px solid #c3d8e5;
            border-radius: 12px;
            background: #f4fbff;
            padding: 10px 12px;
            margin-bottom: 10px;
          }
          .equalization-box {
            background: linear-gradient(180deg, #eef8f2, #f8fcfa);
            border-color: #b8d7c0;
          }
          .eq-metric-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
            gap: 8px;
            margin-top: 10px;
          }
          .eq-metric {
            border: 1px solid #c8ded0;
            border-radius: 10px;
            padding: 8px 9px;
            background: rgba(255, 255, 255, 0.78);
          }
          .eq-metric strong,
          .eq-metric span {
            display: block;
          }
          .eq-metric span,
          .eq-support-note,
          .context-item p {
            color: #355748;
          }
          .eq-support-note {
            margin-top: 10px;
            font-size: 0.84rem;
          }
          .context-list {
            display: grid;
            gap: 8px;
          }
          .context-item {
            border: 1px solid #c7dbe8;
            border-radius: 12px;
            padding: 10px 12px;
            background: #fbfdff;
          }
          .context-item h4 {
            margin: 0 0 4px;
            font-size: 0.95rem;
          }
          .context-item p {
            margin: 2px 0;
            font-size: 0.9rem;
          }
          .maintenance-select,
          .quality-table {
            width: 100%;
          }
          .maintenance-select {
            margin-top: 6px;
            padding: 8px 10px;
            border-radius: 10px;
            border: 1px solid #9fbccc;
            background: #fff;
          }
          .quality-table {
            border-collapse: collapse;
            font-size: 0.88rem;
          }
          .quality-table th,
          .quality-table td {
            border-bottom: 1px solid #dae8f2;
            padding: 7px 5px;
            text-align: left;
          }
          .status-pill {
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 0.74rem;
            font-weight: 700;
          }
          .status-pill.good {
            background: #def6ea;
            color: #0e7a4c;
          }
          .status-pill.bad {
            background: #fde5e5;
            color: #a32b2b;
          }
          .status-pill.pending {
            background: #edf4f8;
            color: #4b6677;
          }
          .btn {
            border: 1px solid #95b2c2;
            border-radius: 12px;
            background: linear-gradient(180deg, #f8fdff, #e8f3f9);
            color: #12435f;
            padding: 10px 12px;
            cursor: pointer;
            font-weight: 700;
            font-size: 0.9rem;
          }
          .btn:hover {
            filter: brightness(0.98);
          }
          .lab-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
          }
        </style>
      </head>
      <body>
        <main>
          <header>
            <h1>${title}</h1>
            <p>Ventana sincronizada con la operacion actual de PTAR EduLab.</p>
          </header>
          <section>${getContextViewHtml(view)}</section>
        </main>
      </body>
    </html>
  `;
}

function isInfoWindowOpen(view) {
  const popup = infoWindowRefs.get(view);
  return Boolean(popup && !popup.closed);
}

function closeInfoWindow(view) {
  const popup = infoWindowRefs.get(view);
  if (popup && !popup.closed) popup.close();
  infoWindowRefs.delete(view);
  renderActionPanelActive();
}

function bindInfoWindow(popup, view) {
  popup.onbeforeunload = () => {
    if (infoWindowRefs.get(view) === popup) {
      infoWindowRefs.delete(view);
      renderActionPanelActive();
    }
  };

  popup.document.addEventListener("click", (event) => {
    const target = event.target instanceof popup.Element ? event.target : null;
    const button = target?.closest("button");
    if (!button) return;

    if (button.dataset.openLab === "coag") {
      openCoagulationLab();
      return;
    }
    if (button.dataset.openLab === "chlor") {
      openChlorinationLab();
      return;
    }
    if (button.dataset.openStoreWindow) {
      openEquipmentStoreWindow();
      return;
    }
    if (button.dataset.exportCsv) {
      downloadCSV();
      return;
    }
    if (button.dataset.backLast) {
      closeInfoWindow(view);
      if (ui.lastNonDetailView === "store") {
        openEquipmentStoreWindow();
        return;
      }
      if (ui.lastNonDetailView && ui.lastNonDetailView !== view) {
        openInfoWindow(ui.lastNonDetailView);
      }
    }
  });

  popup.document.addEventListener("change", (event) => {
    const target = event.target instanceof popup.Element ? event.target : null;
    const select = target?.closest("select[data-maint-module]");
    if (!select) return;
    const moduleId = select.dataset.maintModule;
    state.pendingMaintenance[moduleId] = select.value;
    state.logs.unshift(
      `Mantenimiento programado para ${getModuleById(moduleId).name}: ${SIM_CONFIG.maintenance[select.value].label}.`
    );
    renderAll();
  });
}

function renderInfoWindow(view) {
  if (!isInfoWindowOpen(view)) return;
  const popup = infoWindowRefs.get(view);
  popup.document.open();
  popup.document.write(getInfoWindowDocument(view));
  popup.document.close();
  bindInfoWindow(popup, view);
}

function openInfoWindow(view, options = {}) {
  if (view === "moduleDetail") {
    closeInfoWindow("riverImpact");
    setContextView(view, options);
    openModuleDetailModal();
    return;
  }
  if (view === "riverImpact" && modalMode === "moduleDetail") {
    closeModal();
  }
  if (view === "riverImpact") closeInfoWindow("moduleDetail");
  setContextView(view, options);
  if (!isInfoWindowOpen(view)) {
    const popup = window.open("", `ptar-edulab-${view}`, getInfoWindowSize(view));
    if (!popup) return;
    infoWindowRefs.set(view, popup);
  }
  renderInfoWindow(view);
  infoWindowRefs.get(view)?.focus();
  renderActionPanelActive();
}

function renderOpenInfoWindows() {
  for (const view of Array.from(infoWindowRefs.keys())) {
    if (!isInfoWindowOpen(view)) {
      infoWindowRefs.delete(view);
      continue;
    }
    renderInfoWindow(view);
  }
}

function openModuleDetailModal() {
  modalMode = "moduleDetail";
  els.modalBackdrop.classList.add("pass-through");
  els.modalContent.innerHTML = `
    <div class="lab-head">
      <h3>Detalle del equipo seleccionado</h3>
      <button class="btn ghost" id="btn-close-modal">Cerrar</button>
    </div>
    ${contextViewModuleDetail(false)}
  `;
  els.modalBackdrop.classList.remove("hidden");
  els.modalContent.querySelector("#btn-close-modal").addEventListener("click", closeModal);
}

function renderActionPanelActive() {
  for (const button of els.actionPanel.querySelectorAll("button[data-view]")) {
    const view = button.dataset.view;
    const active =
      (view === "store" && isStoreWindowOpen()) ||
      (view !== "store" && isInfoWindowOpen(view));
    button.classList.toggle("active", active);
  }
}

function clearSceneSelectionToParameters() {
  ui.selectedModuleId = null;
  ui.selectedSceneTarget = null;
  ui.activeContextView = "parameters";
  ui.lastNonDetailView = "parameters";
  if (modalMode === "moduleDetail") {
    els.modalBackdrop.classList.remove("pass-through");
    els.modalBackdrop.classList.add("hidden");
    els.modalContent.innerHTML = "";
    modalMode = null;
  }
  closeInfoWindow("moduleDetail");
  closeInfoWindow("riverImpact");
  renderAll();
}

function closeSceneDetailWindows() {
  if (modalMode === "moduleDetail") {
    els.modalBackdrop.classList.remove("pass-through");
    els.modalBackdrop.classList.add("hidden");
    els.modalContent.innerHTML = "";
    modalMode = null;
  }
  closeInfoWindow("moduleDetail");
  closeInfoWindow("riverImpact");
}

function closeAllInfoWindows() {
  for (const view of Array.from(infoWindowRefs.keys())) {
    closeInfoWindow(view);
  }
}

function getInfoWindowSize(view) {
  if (view === "glossary") return "popup=yes,width=980,height=780";
  if (view === "parameters") return "popup=yes,width=1040,height=780";
  return "popup=yes,width=920,height=760";
}

function getSceneSpriteForModule(moduleId) {
  const sprite = sceneLayout.spritesByModule.get(moduleId);
  if (!sprite || sprite.visible === false) return null;
  return sprite;
}

function isStoreWindowOpen() {
  return Boolean(storeWindowRef && !storeWindowRef.closed);
}

function getEquipmentStoreCardsHtml() {
  return SIM_CONFIG.modules
    .map((module) => {
      const installed = state.installedModules.includes(module.id);
      return `
        <article class="store-card">
          <div class="store-card-top">
            <div>
              <h2>${escapeHtml(module.name)}</h2>
              <p>${escapeHtml(module.stage)}</p>
            </div>
            <span class="store-pill ${installed ? "installed" : "available"}">${installed ? "Installed" : "Available"}</span>
          </div>
          <dl class="store-metrics">
            <div><dt>CAPEX</dt><dd>${fmtMoney(module.capex)}</dd></div>
            <div><dt>OPEX</dt><dd>${fmtMoney(module.opex)}/sem</dd></div>
          </dl>
          <button class="store-btn" type="button" data-store-action="${installed ? "remove" : "add"}" data-store-module="${module.id}">
            ${installed ? "Retirar modulo" : "Instalar modulo"}
          </button>
        </article>
      `;
    })
    .join("");
}

function bindEquipmentStoreWindow(popup) {
  popup.onbeforeunload = () => {
    if (storeWindowRef === popup) {
      storeWindowRef = null;
      renderActionPanelActive();
    }
  };

  popup.document.addEventListener("click", (event) => {
    const target = event.target instanceof popup.Element ? event.target : null;
    const button = target?.closest("button[data-store-module]");
    if (!button) return;
    const moduleId = button.dataset.storeModule;
    const action = button.dataset.storeAction;
    if (!moduleId || !action) return;
    applyStoreAction(moduleId, action);
  });
}

function renderEquipmentStoreWindow() {
  if (!isStoreWindowOpen()) return;

  const popup = storeWindowRef;
  popup.document.open();
  popup.document.write(`
    <!DOCTYPE html>
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>PTAR EduLab Equipment Store</title>
        <style>
          :root {
            color-scheme: light;
            --bg: #eef5f9;
            --panel: #ffffff;
            --line: #b9d2df;
            --ink: #143950;
            --muted: #5c7a8e;
            --accent: #1476a6;
            --accent-strong: #0c5a80;
            --danger: #a74232;
            --ok: #1f8e5a;
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: "Segoe UI", Tahoma, Arial, sans-serif;
            background:
              radial-gradient(circle at top, rgba(255, 255, 255, 0.9), transparent 38%),
              linear-gradient(180deg, #f3f9fc, var(--bg));
            color: var(--ink);
          }
          main {
            max-width: 980px;
            margin: 0 auto;
            padding: 20px;
          }
          header {
            margin-bottom: 14px;
            padding: 18px;
            border: 1px solid var(--line);
            border-radius: 16px;
            background: rgba(255, 255, 255, 0.92);
          }
          h1 {
            margin: 0 0 6px;
            font-size: 1.4rem;
          }
          header p {
            margin: 0;
            color: var(--muted);
          }
          .store-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
            gap: 14px;
          }
          .store-card {
            display: grid;
            gap: 12px;
            padding: 16px;
            border: 1px solid var(--line);
            border-radius: 16px;
            background: var(--panel);
            box-shadow: 0 14px 28px rgba(28, 74, 99, 0.08);
          }
          .store-card-top {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 10px;
          }
          .store-card h2 {
            margin: 0 0 4px;
            font-size: 1rem;
          }
          .store-card p {
            margin: 0;
            color: var(--muted);
            font-size: 0.9rem;
          }
          .store-pill {
            padding: 4px 8px;
            border-radius: 999px;
            font-size: 0.74rem;
            font-weight: 700;
            border: 1px solid currentColor;
            white-space: nowrap;
          }
          .store-pill.available {
            color: var(--accent-strong);
            background: #edf8fd;
          }
          .store-pill.installed {
            color: var(--ok);
            background: #edf9f2;
          }
          .store-metrics {
            display: grid;
            gap: 8px;
            margin: 0;
          }
          .store-metrics div {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            padding: 8px 10px;
            border-radius: 12px;
            background: #f6fbfe;
          }
          .store-metrics dt {
            color: var(--muted);
            font-weight: 600;
          }
          .store-metrics dd {
            margin: 0;
            font-weight: 800;
          }
          .store-btn {
            border: 1px solid #91b7cb;
            border-radius: 12px;
            background: linear-gradient(180deg, #f8fdff, #e5f3fa);
            color: var(--ink);
            padding: 10px 12px;
            cursor: pointer;
            font-weight: 800;
          }
          .store-btn:hover {
            filter: brightness(0.98);
          }
          .store-btn[data-store-action="remove"] {
            border-color: #d0a59f;
            background: linear-gradient(180deg, #fff7f5, #fce8e3);
            color: var(--danger);
          }
        </style>
      </head>
      <body>
        <main>
          <header>
            <h1>Equipment store</h1>
            <p>Instale o retire modulos del simulador desde esta ventana, sin ocupar el panel contextual.</p>
          </header>
          <section class="store-grid">${getEquipmentStoreCardsHtml()}</section>
        </main>
      </body>
    </html>
  `);
  popup.document.close();
  bindEquipmentStoreWindow(popup);
}

function openEquipmentStoreWindow() {
  if (!isStoreWindowOpen()) {
    storeWindowRef = window.open("", "ptar-edulab-equipment-store", "popup=yes,width=980,height=760");
  }
  if (!isStoreWindowOpen()) return;
  renderEquipmentStoreWindow();
  storeWindowRef.focus();
  renderActionPanelActive();
}

function applyStoreAction(moduleId, action) {
  if (action === "add") addModule(state, moduleId);
  if (action === "remove") {
    if (ui.selectedModuleId === moduleId) {
      ui.selectedModuleId = null;
      ui.selectedSceneTarget = null;
      closeSceneDetailWindows();
    }
    removeModule(state, moduleId);
  }
  renderAll();
}

function renderIsometricScene() {
  const installed = getInstalledOrdered();
  els.isoModulesLayer.innerHTML = "";

  if (!installed.length) {
    const empty = document.createElement("div");
    empty.className = "iso-empty";
    empty.textContent = "Planta vacia. Abra Equipment store para instalar modulos.";
    els.isoModulesLayer.appendChild(empty);
    return;
  }

  installed.forEach((moduleId, index) => {
    const module = getModuleById(moduleId);
    const health = Math.round(state.moduleHealth[moduleId] ?? 100);
    const warnings = getModuleWarnings(moduleId);
    const sceneSprite = getSceneSpriteForModule(moduleId);

    const unit = document.createElement("button");
    unit.type = "button";
    unit.className = `iso-unit ${ui.selectedModuleId === moduleId ? "selected" : ""}`;
    unit.dataset.moduleId = moduleId;
    unit.title = `${module.name}${warnings.length ? ` | ${warnings.join(", ")}` : ""}`;

    if (sceneSprite) {
      const wsWidth = Math.max(1, sceneLayout.workspace.width || DEFAULT_SCENE_WORKSPACE.width);
      const wsHeight = Math.max(1, sceneLayout.workspace.height || DEFAULT_SCENE_WORKSPACE.height);
      unit.classList.add("from-layout");
      unit.style.left = `${(sceneSprite.x / wsWidth) * 100}%`;
      unit.style.top = `${(sceneSprite.y / wsHeight) * 100}%`;
      unit.style.width = `${(sceneSprite.width / wsWidth) * 100}%`;
      unit.style.height = `${(sceneSprite.height / wsHeight) * 100}%`;
      unit.style.zIndex = String(20 + sceneSprite.z);

      if (sceneSprite.imageData) {
        const spriteImage = document.createElement("img");
        spriteImage.className = "iso-unit-sprite";
        spriteImage.src = sceneSprite.imageData;
        spriteImage.alt = module.name;
        unit.appendChild(spriteImage);
      }

      const overlay = document.createElement("div");
      overlay.className = "iso-unit-overlay";
      overlay.innerHTML = `
        <span class="unit-name">${escapeHtml(module.name)}</span>
        <div class="unit-health"><span style="width:${health}%"></span></div>
        <div class="unit-val">${health}%</div>
      `;
      unit.appendChild(overlay);
      if (warnings.length) {
        const warn = document.createElement("span");
        warn.className = "warn-dot";
        warn.textContent = "!";
        unit.appendChild(warn);
      }
    } else {
      const pos = MODULE_SCENE_POS[moduleId] || { x: 12 + index * 7, y: 48 + (index % 3) * 5 };
      unit.style.left = `${pos.x}%`;
      unit.style.top = `${pos.y}%`;
      unit.style.zIndex = String(20 + index);
      unit.innerHTML = `
        <span class="unit-name">${escapeHtml(module.name)}</span>
        <div class="unit-health"><span style="width:${health}%"></span></div>
        <div class="unit-val">${health}%</div>
        ${warnings.length ? '<span class="warn-dot">!</span>' : ""}
      `;
    }

    els.isoModulesLayer.appendChild(unit);
  });
}

function renderHeader() {
  const last = state.history[state.history.length - 1];
  const compliancePct = last
    ? Math.round((Object.values(last.compliance).filter(Boolean).length / SIM_CONFIG.parameters.length) * 100)
    : 0;

  els.metricWeek.textContent = `${Math.min(state.week, SIM_CONFIG.totalWeeks)}/${SIM_CONFIG.totalWeeks}`;
  els.metricEvent.textContent = state.pendingWeek?.eventName || last?.event || "-";
  els.metricCompliance.textContent = `${compliancePct}%`;
  els.metricImpact.textContent = `${state.impactScore} (${impactLabel(state.impactScore)})`;
  els.metricCost.textContent = fmtMoney(state.costs.total);
}

function renderOperateUI() {
  fitSceneToViewport();
  renderIsometricScene();
  renderActionPanelActive();
  renderEquipmentStoreWindow();
  renderOpenInfoWindows();
  if (modalMode === "moduleDetail") {
    openModuleDetailModal();
  }
}

function updateFinalScreen() {
  const avgHealthValues = Object.values(state.moduleHealth);
  const avgHealth = avgHealthValues.length
    ? avgHealthValues.reduce((sum, val) => sum + val, 0) / avgHealthValues.length
    : 0;
  const eco = getEconomicEfficiency(state);

  els.finalSummary.innerHTML = `
    <div class="final-kpis">
      <div class="kpi"><strong>Semanas en cumplimiento</strong><div>${state.complianceWeeks}/${SIM_CONFIG.totalWeeks}</div></div>
      <div class="kpi"><strong>Impacto acumulado</strong><div>${state.impactScore} (${impactLabel(state.impactScore)})</div></div>
      <div class="kpi"><strong>Estado promedio equipos</strong><div>${avgHealth.toFixed(1)}%</div></div>
      <div class="kpi"><strong>Costo total</strong><div>${fmtMoney(state.costs.total)}</div></div>
      <div class="kpi"><strong>Eficiencia economica</strong><div>${eco.label} (${fmtMoney(eco.metric)}/semana cumpliendo)</div></div>
      <div class="kpi"><strong>Balance final</strong><div>${fmtMoney(state.balance)}</div></div>
    </div>
  `;

  els.finalTableBody.innerHTML = state.history
    .map((row) => {
      const compliantParams = Object.values(row.compliance).filter(Boolean).length;
      const pct = Math.round((compliantParams / SIM_CONFIG.parameters.length) * 100);
      return `
        <tr>
          <td>${row.week}</td>
          <td>${row.event}</td>
          <td>${pct}%</td>
          <td>${row.impactAccumulated}</td>
          <td>${fmtMoney(row.cumulativeCost)}</td>
        </tr>
      `;
    })
    .join("");
}

function renderAll() {
  renderHeader();
  if (state.screen === "operate") renderOperateUI();
  if (state.screen === "final") updateFinalScreen();
}

function closeModal() {
  const wasModuleDetail = modalMode === "moduleDetail";
  els.modalBackdrop.classList.remove("pass-through");
  els.modalBackdrop.classList.add("hidden");
  els.modalContent.innerHTML = "";
  modalMode = null;
  if (wasModuleDetail && ui.activeContextView === "moduleDetail") {
    ui.activeContextView = ui.lastNonDetailView || "summary";
    renderAll();
  }
}

function applyCoagDose(dose) {
  state.weeklySettings.coagDose = Number(dose);
  state.logs.unshift(`Laboratorio: coagulante ajustado a ${state.weeklySettings.coagDose} mg/L.`);
  closeModal();
  renderAll();
}

function applyChlorDose(dose) {
  state.weeklySettings.chlorDose = Number(dose);
  state.logs.unshift(`Laboratorio: dosis de cloro ajustada a ${state.weeklySettings.chlorDose} mg/L.`);
  closeModal();
  renderAll();
}

function openCoagulationLab() {
  modalMode = "coag";
  const turbidity = state.pendingWeek?.influent?.turbidity || SIM_CONFIG.influentBase.turbidity;
  const cards = SIM_CONFIG.coagulationJarTest.doses
    .map((dose) => {
      const result = evaluateCoagDose(dose, turbidity);
      const waterHeight = Math.max(8, 75 - result.removalFraction * 48);
      const color = result.removalFraction >= 0.6 ? "#9cd4ec" : result.removalFraction >= 0.3 ? "#7b9dae" : "#725f49";
      return `
        <article class="jar-card">
          <div class="jar">
            <div class="jar-water" style="height:${waterHeight}px; background:${color}"></div>
          </div>
          <div><strong>${dose} mg/L</strong></div>
          <div>Remocion turbidez: ${result.removal}%</div>
          <div>Costo: ${fmtMoney(result.cost)}</div>
          <button class="btn" data-coag-dose="${dose}">Aplicar dosis</button>
        </article>
      `;
    })
    .join("");

  els.modalContent.innerHTML = `
    <div class="lab-head">
      <h3>Prueba de jarras - Coagulacion</h3>
      <div class="lab-placeholder-icon">CJ</div>
      <button class="btn ghost" id="btn-close-modal">Cerrar</button>
    </div>
    <p>Turbidez de entrada estimada: <strong>${turbidity.toFixed(1)} NTU</strong></p>
    <div class="lab-grid">${cards}</div>
  `;
  els.modalBackdrop.classList.remove("hidden");

  els.modalContent.querySelector("#btn-close-modal").addEventListener("click", closeModal);
  for (const button of els.modalContent.querySelectorAll("button[data-coag-dose]")) {
    button.addEventListener("click", () => applyCoagDose(button.dataset.coagDose));
  }
}

function openChlorinationLab() {
  modalMode = "chlor";
  const source = state.history[state.history.length - 1]?.effluent || state.pendingWeek?.influent || SIM_CONFIG.influentBase;
  const cards = SIM_CONFIG.chlorinationTest.doses
    .map((dose) => {
      const result = evaluateChlorDose(dose, source.turbidity, source.dbo);
      return `
        <article class="jar-card">
          <div class="lab-placeholder-icon" style="width:56px;height:56px;">CL</div>
          <div><strong>${dose} mg/L</strong></div>
          <div>Reduccion E. coli: ${result.reduction}%</div>
          <div>Costo: ${fmtMoney(result.cost)}</div>
          <button class="btn" data-chlor-dose="${dose}">Aplicar dosis</button>
        </article>
      `;
    })
    .join("");

  els.modalContent.innerHTML = `
    <div class="lab-head">
      <h3>Prueba simplificada de cloracion</h3>
      <button class="btn ghost" id="btn-close-modal">Cerrar</button>
    </div>
    <p>Turbidez estimada: <strong>${source.turbidity.toFixed(1)} NTU</strong> | DBO residual: <strong>${source.dbo.toFixed(1)} mg/L</strong></p>
    <div class="lab-grid">${cards}</div>
  `;
  els.modalBackdrop.classList.remove("hidden");

  els.modalContent.querySelector("#btn-close-modal").addEventListener("click", closeModal);
  for (const button of els.modalContent.querySelectorAll("button[data-chlor-dose]")) {
    button.addEventListener("click", () => applyChlorDose(button.dataset.chlorDose));
  }
}

function downloadCSV() {
  const csv = exportHistoryToCSV(state);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "ptar_edulab_resultados.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function runCurrentWeek() {
  if (!state.startedOperation) return;
  if (isSimulationComplete(state)) return;
  const result = runWeek(state);
  if (!result) return;
  if (isSimulationComplete(state)) {
    showScreen("final");
  }
  renderAll();
}

function startOperationFromSelections() {
  state = createInitialState({
    budgetMode: els.startBudget.value,
    normativeMode: els.startNorm.value
  });
  state.startedOperation = true;
  prepareWeek(state);
  ui.activeContextView = "summary";
  ui.lastNonDetailView = "summary";
  ui.selectedModuleId = null;
  ui.selectedSceneTarget = null;
  showScreen("operate");
  renderAll();
}

function bootInTestMode() {
  state = createInitialState({ budgetMode: "tight", normativeMode: "standard" });
  state.startedOperation = true;
  addModule(state, "screens");
  addModule(state, "equalization");
  addModule(state, "primarySed");
  addModule(state, "chlorination");
  prepareWeek(state);
  ui.activeContextView = "summary";
  ui.lastNonDetailView = "summary";
  ui.selectedModuleId = null;
  ui.selectedSceneTarget = null;
  showScreen("operate");
  renderAll();
}

function handleKeyboardFlow(event) {
  const code = event.code;
  const isEnter = code === "Enter" || event.key === "Enter";
  const isSpace = code === "Space" || event.key === " ";

  if (!els.modalBackdrop.classList.contains("hidden")) {
    if (isEnter) {
      if (modalMode === "coag") applyCoagDose(state.weeklySettings.coagDose);
      if (modalMode === "chlor") applyChlorDose(state.weeklySettings.chlorDose);
      event.preventDefault();
      return;
    }
    if (code === "Escape") {
      if (modalMode === "moduleDetail") {
        clearSceneSelectionToParameters();
        event.preventDefault();
        return;
      }
      closeModal();
      event.preventDefault();
    }
    return;
  }

  if (state.screen === "start" && isEnter) {
    startOperationFromSelections();
    event.preventDefault();
    return;
  }

  if (state.screen === "operate") {
    if (code === "KeyA") {
      openCoagulationLab();
      event.preventDefault();
      return;
    }
    if (code === "KeyB") {
      openChlorinationLab();
      event.preventDefault();
      return;
    }
    if (isSpace) {
      runCurrentWeek();
      event.preventDefault();
    }
    return;
  }

  if (state.screen === "final" && isEnter) {
    state = createInitialState();
    showScreen("start");
    renderAll();
    event.preventDefault();
  }
}

function setupEventHandlers() {
  els.btnStartBuild.addEventListener("click", startOperationFromSelections);

  els.actionPanel.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.dataset.view) {
      if (button.dataset.view === "store") {
        setContextView("store");
        openEquipmentStoreWindow();
        return;
      }
      openInfoWindow(button.dataset.view);
      return;
    }
    if (button.dataset.action === "run-week") {
      runCurrentWeek();
    }
  });

  els.screens.final.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-export-csv]");
    if (!button) return;
    downloadCSV();
  });

  els.isoModulesLayer.addEventListener("click", (event) => {
    const unit = event.target.closest("[data-module-id]");
    if (!unit) return;
    const moduleId = unit.dataset.moduleId;
    openInfoWindow("moduleDetail", { moduleId, sceneTarget: `module:${moduleId}` });
  });

  els.isoScene.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest("[data-module-id], #river-hotspot, button, a, input, select, textarea")) return;
    clearSceneSelectionToParameters();
  });

  els.riverHotspot.addEventListener("click", () => {
    openInfoWindow("riverImpact", { moduleId: null, sceneTarget: "river" });
  });

  els.btnRestart.addEventListener("click", () => {
    state = createInitialState();
    ui.activeContextView = "summary";
    ui.lastNonDetailView = "summary";
    ui.selectedModuleId = null;
    ui.selectedSceneTarget = null;
    showScreen("start");
    renderAll();
  });

  els.modalBackdrop.addEventListener("click", (event) => {
    if (event.target !== els.modalBackdrop) return;
    if (modalMode === "moduleDetail") {
      clearSceneSelectionToParameters();
      return;
    }
    closeModal();
  });

  window.addEventListener("keydown", handleKeyboardFlow);
  window.addEventListener("resize", fitSceneToViewport);
}

function renderTextState() {
  const moduleWarnings = Object.fromEntries(getInstalledOrdered().map((moduleId) => [moduleId, getModuleWarnings(moduleId)]));
  return JSON.stringify({
    coordinate_system: "UI layout DOM, not canvas; x increases right, y increases down.",
    screen: state.screen,
    week: state.week,
    totalWeeks: SIM_CONFIG.totalWeeks,
    activeContextView: ui.activeContextView,
    selectedModuleId: ui.selectedModuleId,
    selectedSceneTarget: ui.selectedSceneTarget,
    hasLegacyLeftColumn: Boolean(document.getElementById("installed-modules")),
    controlPanelSplit: Boolean(document.getElementById("context-panel") && document.getElementById("action-panel")),
    topActionBar: Boolean(document.querySelector(".scene-toolbar")),
    openInfoWindows: Array.from(infoWindowRefs.keys()).filter((view) => isInfoWindowOpen(view)),
    storeWindowOpen: isStoreWindowOpen(),
    sceneLayoutStatus: sceneLayout.status,
    sceneLayoutModules: Array.from(sceneLayout.spritesByModule.keys()),
    installedModules: state.installedModules,
    moduleHealth: state.moduleHealth,
    moduleWarnings,
    equalizationApplied: Boolean(state.pendingWeek?.equalizationApplied),
    historyLength: state.history.length,
    impactScore: state.impactScore,
    totalCost: state.costs.total
  });
}

function bootstrap() {
  setupEventHandlers();
  void loadSimulatorSceneLayout();
  fitSceneToViewport();
  const params = new URLSearchParams(window.location.search);
  ui.testMode = params.get("testMode") === "operate";
  if (ui.testMode) {
    bootInTestMode();
    return;
  }
  showScreen("start");
  renderAll();
}

window.render_game_to_text = renderTextState;
window.advanceTime = async (_ms) => {
  renderAll();
};

bootstrap();
