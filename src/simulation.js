import { SIM_CONFIG, getModuleById } from "./config.js";

function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function roundByParam(key, value) {
  if (key === "ph") return Number(value.toFixed(2));
  if (key === "eColi") return Math.max(0, Math.round(value));
  return Number(value.toFixed(1));
}

function normalizeWater(water) {
  const next = {};
  for (const parameter of SIM_CONFIG.parameters) {
    const key = parameter.key;
    const raw = key === "ph" ? clamp(water[key], 0, 14) : Math.max(0, water[key]);
    next[key] = roundByParam(key, raw);
  }
  return next;
}

function evaluateAgainstNorm(water, normMode) {
  const limits = SIM_CONFIG.normativeModes[normMode].limits;
  const byParameter = {};
  let passCount = 0;

  for (const parameter of SIM_CONFIG.parameters) {
    const key = parameter.key;
    if (key === "ph") {
      const [min, max] = limits.ph;
      const ok = water.ph >= min && water.ph <= max;
      byParameter.ph = ok;
      if (ok) passCount += 1;
      continue;
    }
    const ok = water[key] <= limits[key];
    byParameter[key] = ok;
    if (ok) passCount += 1;
  }

  return {
    byParameter,
    passCount,
    failCount: SIM_CONFIG.parameters.length - passCount,
    allPass: passCount === SIM_CONFIG.parameters.length
  };
}

function impactPointsForParameter(key, value, normMode) {
  const limits = SIM_CONFIG.normativeModes[normMode].limits;
  if (key === "ph") {
    const [min, max] = limits.ph;
    if (value >= min && value <= max) return 0;
    const deviation = value < min ? min - value : value - max;
    if (deviation <= 0.5) return 2;
    if (deviation <= 1.5) return 5;
    return 10;
  }
  if (value <= limits[key]) return 0;
  const ratio = value / limits[key];
  if (ratio <= 1.2) return 2;
  if (ratio <= 1.8) return 5;
  return 10;
}

function computeImpactDelta(effluent, normMode) {
  let delta = 0;
  for (const parameter of SIM_CONFIG.parameters) {
    delta += impactPointsForParameter(parameter.key, effluent[parameter.key], normMode);
  }
  return delta;
}

function moduleHealthFactor(health) {
  if (health < 15) return 0.5;
  if (health < 40) return 0.8;
  return 1;
}

function buildModuleEventFactor(module, event, equalizationInstalled) {
  if (!event) return 1;
  let factor = 1;
  const tags = new Set(module.tags || []);
  if (module.tags?.includes("sedimentation") || module.id === "primarySed") tags.add("sedimentation");

  for (const [tag, multiplier] of Object.entries(event.moduleMultiplier || {})) {
    if (tags.has(tag)) factor *= multiplier;
  }

  if (equalizationInstalled) {
    // Ecualizacion reduce impacto de eventos ~60%
    factor = 1 - (1 - factor) * 0.4;
  }
  return factor;
}

function shavePeak(value, threshold, retention) {
  if (value <= threshold) return value;
  return threshold + (value - threshold) * retention;
}

function isEqualizationProtectedModule(module) {
  if (!module || module.id === "equalization") return false;
  return Boolean(
    module.tags?.includes("bio") ||
      module.tags?.includes("filtration") ||
      module.tags?.includes("sedimentation") ||
      module.id === "primarySed"
  );
}

function getInstalledModulesInOrder(state) {
  return SIM_CONFIG.treatmentOrder.filter((id) => state.installedModules.includes(id));
}

function getProjectedModuleHealth(state, moduleId) {
  const currentHealth = state.moduleHealth[moduleId] ?? 100;
  const choice = state.pendingMaintenance[moduleId] || "none";
  const conf = SIM_CONFIG.maintenance[choice] || SIM_CONFIG.maintenance.none;
  return clamp(currentHealth + conf.boost, 0, 100);
}

function getModuleStressFlags(module, incomingWater, eventId, health) {
  return {
    healthLow: health < 40,
    organicOverload: Boolean(module.tags?.includes("bio") && incomingWater.dbo > 250),
    turbidityOverload: Boolean(module.tags?.includes("filtration") && incomingWater.turbidity > 150),
    cloggingEvent: Boolean(module.tags?.includes("filtration") && eventId === "clogging"),
    powerEvent: Boolean((module.tags?.includes("bio") || module.tags?.includes("uv")) && eventId === "powerOutage")
  };
}

function getOverloadFactor(flags, deterministic = false) {
  let overloadFactor = 1;
  if (flags.organicOverload) overloadFactor *= deterministic ? 0.875 : randomRange(0.85, 0.9);
  if (flags.turbidityOverload) overloadFactor *= 0.86;
  return overloadFactor;
}

function calculateModuleDegradation(module, flags, event, equalizationInstalled) {
  let degradation = 2;
  if (flags.organicOverload || flags.turbidityOverload) degradation = Math.max(degradation, 4);
  if (event?.severe) degradation = Math.max(degradation, 6);
  if (equalizationInstalled && isEqualizationProtectedModule(module)) {
    degradation = Math.max(1, degradation - SIM_CONFIG.equalization.downstreamWearReduction);
  }
  return degradation;
}

export function generateInfluent() {
  const base = SIM_CONFIG.influentBase;
  const variation = SIM_CONFIG.influentVariation;
  return normalizeWater({
    ph: base.ph + randomRange(-variation.ph, variation.ph),
    dbo: base.dbo + randomRange(-variation.dbo, variation.dbo),
    sst: base.sst + randomRange(-variation.sst, variation.sst),
    turbidity: base.turbidity + randomRange(-variation.turbidity, variation.turbidity),
    nTotal: base.nTotal + randomRange(-variation.nTotal, variation.nTotal),
    pTotal: base.pTotal + randomRange(-variation.pTotal, variation.pTotal),
    eColi: base.eColi * (1 + randomRange(-variation.eColi, variation.eColi))
  });
}

function generateIndustrialShockAdditive(equalized) {
  const scale = equalized ? 0.4 : 1;
  const phShift = (Math.random() < 0.5 ? -1.2 : 1.0) * scale;
  const boostSst = Math.random() < 0.5;
  return {
    phShift,
    dbo: 120 * scale,
    sst: boostSst ? 35 * scale : 0,
    turbidity: boostSst ? 0 : 40 * scale
  };
}

function chooseWeeklyEvent(state) {
  const recent = state.history.slice(-2).filter((row) => row.eventId !== null).length;
  const probability = recent >= 2 ? 0.1 : 0.25;
  if (Math.random() > probability) return null;
  const list = SIM_CONFIG.events;
  return list[Math.floor(Math.random() * list.length)];
}

function applyEventToInfluent(influent, event, equalizationInstalled) {
  if (!event) return { influent, eventNote: "Sin evento externo." };
  const scale = equalizationInstalled ? 0.4 : 1;
  const water = deepCopy(influent);
  let eventNote = `Evento semanal: ${event.name}.`;

  if (event.id === "industrialShock") {
    const dynamic = generateIndustrialShockAdditive(equalizationInstalled);
    water.ph += dynamic.phShift;
    water.dbo += dynamic.dbo;
    water.sst += dynamic.sst;
    water.turbidity += dynamic.turbidity;
    eventNote += " Variacion brusca de pH y aumento de carga organica.";
  } else {
    for (const [key, delta] of Object.entries(event.additive || {})) {
      water[key] += delta * scale;
    }
  }

  return {
    influent: normalizeWater(water),
    eventNote
  };
}

export function applyEqualizationBuffer(rawInfluent) {
  const conf = SIM_CONFIG.equalization.peakShaving;
  const water = deepCopy(rawInfluent);
  water.ph = conf.phCenter + (water.ph - conf.phCenter) * conf.phDeviationRetention;
  water.dbo = shavePeak(water.dbo, conf.dboThreshold, conf.dboExcessRetention);
  water.sst = shavePeak(water.sst, conf.sstThreshold, conf.sstExcessRetention);
  water.turbidity = shavePeak(water.turbidity, conf.turbidityThreshold, conf.turbidityExcessRetention);

  const influent = normalizeWater(water);
  const summary = {
    ph: { raw: rawInfluent.ph, equalized: influent.ph },
    dbo: { raw: rawInfluent.dbo, equalized: influent.dbo },
    sst: { raw: rawInfluent.sst, equalized: influent.sst },
    turbidity: { raw: rawInfluent.turbidity, equalized: influent.turbidity }
  };

  const changed = [];
  if (Math.abs(summary.ph.raw - summary.ph.equalized) >= 0.05) changed.push(`pH ${summary.ph.raw} -> ${summary.ph.equalized}`);
  if (summary.dbo.equalized < summary.dbo.raw) changed.push(`DBO ${summary.dbo.raw} -> ${summary.dbo.equalized} mg/L`);
  if (summary.sst.equalized < summary.sst.raw) changed.push(`SST ${summary.sst.raw} -> ${summary.sst.equalized} mg/L`);
  if (summary.turbidity.equalized < summary.turbidity.raw)
    changed.push(`Turbidez ${summary.turbidity.raw} -> ${summary.turbidity.equalized} NTU`);

  const note =
    "Ecualizacion activa: amortiguo picos del influente y redujo el desgaste aguas abajo." +
    (changed.length ? ` Ajustes: ${changed.join(" | ")}.` : "");

  return { influent, note, summary };
}

export function evaluateCoagDose(dose, turbidityIn) {
  const baseRemoval = SIM_CONFIG.coagulationJarTest.turbidityRemoval[dose] ?? 0;
  let adjusted = baseRemoval;
  let overdose = false;
  if (turbidityIn > 200) adjusted *= 1.1;
  if (turbidityIn < 50 && dose >= 60) {
    adjusted *= 0.9;
    overdose = true;
  }
  adjusted = clamp(adjusted, 0, 0.85);
  return {
    dose,
    removal: Number((adjusted * 100).toFixed(1)),
    removalFraction: adjusted,
    cost: SIM_CONFIG.coagulationJarTest.costs[dose] ?? 0,
    overdose
  };
}

export function evaluateChlorDose(dose, turbidity, dbo) {
  const baseReduction = SIM_CONFIG.chlorinationTest.eColiReduction[dose] ?? 0;
  let reduction = baseReduction;
  if (turbidity > 50) reduction *= 0.75;
  if (dbo > 120) reduction *= 0.85;
  return {
    dose,
    reduction: Number((reduction * 100).toFixed(1)),
    reductionFraction: clamp(reduction, 0, 0.99),
    cost: SIM_CONFIG.chlorinationTest.costs[dose] ?? 0
  };
}

export function calculateWaterColor(water) {
  const turb = water.turbidity;
  const dbo = water.dbo;
  if (turb > 180 || dbo > 250) return "#6c4f3d";
  if (turb > 90 || dbo > 140) return "#7f8b8f";
  if (turb > 40 || dbo > 90) return "#5e92b3";
  return "#8ccbe8";
}

export function impactLabel(score) {
  if (score <= 20) return "Excelente";
  if (score <= 40) return "Aceptable";
  if (score <= 60) return "Impacto moderado";
  return "Impacto alto";
}

export function createInitialState({ budgetMode = "tight", normativeMode = "standard" } = {}) {
  const initialBudget = SIM_CONFIG.budgets[budgetMode].initial;
  return {
    screen: "start",
    budgetMode,
    normativeMode,
    initialBudget,
    week: 1,
    installedModules: [],
    moduleHealth: {},
    weeklySettings: { coagDose: 40, chlorDose: 2 },
    pendingMaintenance: {},
    pendingWeek: null,
    lastWeeklyCosts: { opex: 0, maintenance: 0, chemical: 0, total: 0 },
    costs: { capex: 0, opex: 0, maintenance: 0, chemical: 0, total: 0 },
    balance: initialBudget,
    impactScore: 0,
    complianceWeeks: 0,
    history: [],
    logs: ["Inicia PTAR EduLab. Configure y construya su planta."],
    startedOperation: false
  };
}

export function addModule(state, moduleId) {
  if (state.installedModules.includes(moduleId)) return false;
  const module = getModuleById(moduleId);
  if (!module) return false;
  state.installedModules.push(moduleId);
  state.moduleHealth[moduleId] = 100;
  state.costs.capex += module.capex;
  state.costs.total += module.capex;
  state.balance = state.initialBudget - state.costs.total;
  state.logs.unshift(`Se instalo modulo: ${module.name} (CAPEX ${module.capex}).`);
  return true;
}

export function removeModule(state, moduleId) {
  const idx = state.installedModules.indexOf(moduleId);
  if (idx === -1) return false;
  state.installedModules.splice(idx, 1);
  delete state.moduleHealth[moduleId];
  state.logs.unshift(`Se retiro modulo: ${getModuleById(moduleId)?.name || moduleId}.`);
  return true;
}

export function isSimulationComplete(state) {
  return state.week > SIM_CONFIG.totalWeeks;
}

export function prepareWeek(state) {
  if (isSimulationComplete(state)) return null;
  const equalizationInstalled = state.installedModules.includes("equalization");
  const baseInfluent = generateInfluent();
  const event = chooseWeeklyEvent(state);
  const { influent: rawInfluent, eventNote } = applyEventToInfluent(baseInfluent, event, equalizationInstalled);
  const equalizationResult = equalizationInstalled ? applyEqualizationBuffer(rawInfluent) : null;
  const influent = equalizationResult?.influent || rawInfluent;
  state.pendingWeek = {
    week: state.week,
    eventId: event?.id ?? null,
    eventName: event?.name ?? "Sin evento",
    event,
    rawInfluent,
    influent,
    eventNote,
    equalizationApplied: equalizationInstalled,
    equalizationNote: equalizationResult?.note || "",
    equalizationSummary: equalizationResult?.summary || null
  };
  state.logs.unshift(`Semana ${state.week} preparada. ${eventNote}${equalizationResult ? ` ${equalizationResult.note}` : ""}`);
  return state.pendingWeek;
}

function applyMaintenance(state, weeklyCosts) {
  for (const moduleId of state.installedModules) {
    const choice = state.pendingMaintenance[moduleId] || "none";
    const conf = SIM_CONFIG.maintenance[choice] || SIM_CONFIG.maintenance.none;
    if (conf.cost > 0) {
      state.moduleHealth[moduleId] = clamp((state.moduleHealth[moduleId] || 100) + conf.boost, 0, 100);
      weeklyCosts.maintenance += conf.cost;
    }
  }
}

function applyGenericReduction(water, effects, factor) {
  for (const [key, reduction] of Object.entries(effects || {})) {
    const effective = clamp(reduction * factor, 0, 0.99);
    water[key] = water[key] * (1 - effective);
  }
}

function processModuleWater({ water, module, state, healthFactor, eventFactor, globalFactor, weeklyNotes = null, weeklyCosts = null }) {
  if (module.id === "coagFloc") {
    const dose = state.weeklySettings.coagDose ?? 40;
    const jar = evaluateCoagDose(dose, water.turbidity);
    const scaling = jar.removalFraction / 0.55;

    water.turbidity *= 1 - clamp(jar.removalFraction * healthFactor * eventFactor, 0, 0.95);
    water.sst *= 1 - clamp(0.3 * scaling * healthFactor * eventFactor, 0, 0.9);
    water.pTotal *= 1 - clamp(0.25 * scaling * healthFactor * eventFactor, 0, 0.9);

    if (jar.overdose) {
      water.sst *= 1.05;
      water.ph -= 0.05;
      weeklyNotes?.push("Sobredosificacion en coagulacion: aumento de SST y costo.");
    }
    if (weeklyCosts) weeklyCosts.chemical += jar.cost;
    weeklyNotes?.push(`Coagulacion aplicada: ${dose} mg/L.`);
    return;
  }

  if (module.id === "chlorination") {
    const dose = state.weeklySettings.chlorDose ?? 2;
    const doseResult = evaluateChlorDose(dose, water.turbidity, water.dbo);
    let chlorineFactor = doseResult.reductionFraction;
    if (water.turbidity > 40) {
      chlorineFactor *= 0.7;
      weeklyNotes?.push("Turbidez alta redujo efectividad del cloro.");
    }
    chlorineFactor *= globalFactor;
    water.eColi *= 1 - clamp(chlorineFactor, 0, 0.99);
    if (weeklyCosts) weeklyCosts.chemical += doseResult.cost;
    weeklyNotes?.push(`Cloracion aplicada: ${dose} mg/L.`);
    return;
  }

  if (module.id === "uv") {
    let uvReduction = 0.95;
    if (water.turbidity > 40) {
      uvReduction *= 0.4;
      weeklyNotes?.push("La turbidez alta redujo la efectividad del UV.");
    }
    uvReduction *= globalFactor;
    water.eColi *= 1 - clamp(uvReduction, 0, 0.99);
    return;
  }

  applyGenericReduction(water, module.effects, globalFactor);
}

function calculateOpexForWeek(installedModules) {
  return installedModules
    .map((id) => getModuleById(id))
    .reduce((sum, module) => sum + (module?.opex || 0), 0);
}

export function getModuleOperationSnapshot(state, moduleId) {
  const weekData = state.pendingWeek || prepareWeek(state);
  if (!weekData) return null;

  const installedInOrder = getInstalledModulesInOrder(state);
  if (!installedInOrder.includes(moduleId)) return null;

  const equalizationInstalled = state.installedModules.includes("equalization");
  let water = deepCopy(weekData.influent);

  for (const currentModuleId of installedInOrder) {
    const module = getModuleById(currentModuleId);
    if (!module) continue;

    const health = getProjectedModuleHealth(state, currentModuleId);
    const incomingWater = deepCopy(water);
    const flags = getModuleStressFlags(module, incomingWater, weekData.eventId, health);

    if (currentModuleId === moduleId) {
      const projectedDegradation = calculateModuleDegradation(module, flags, weekData.event, equalizationInstalled);
      return {
        moduleId,
        health,
        incomingWater: normalizeWater(incomingWater),
        warnings: flags,
        projectedDegradation,
        wearProtection: Boolean(equalizationInstalled && isEqualizationProtectedModule(module))
      };
    }

    const healthFactor = moduleHealthFactor(health);
    const eventFactor = buildModuleEventFactor(module, weekData.event, equalizationInstalled);
    const globalFactor = healthFactor * eventFactor * getOverloadFactor(flags, true);
    processModuleWater({ water, module, state, healthFactor, eventFactor, globalFactor });
  }

  return null;
}

export function runWeek(state) {
  if (isSimulationComplete(state)) return null;
  if (!state.pendingWeek || state.pendingWeek.week !== state.week) prepareWeek(state);
  if (!state.pendingWeek) return null;

  const weekData = state.pendingWeek;
  const influent = deepCopy(weekData.influent);
  const weeklyCosts = { opex: calculateOpexForWeek(state.installedModules), maintenance: 0, chemical: 0, total: 0 };
  const weeklyNotes = [weekData.eventNote];
  const equalizationInstalled = state.installedModules.includes("equalization");
  if (weekData.equalizationApplied && weekData.equalizationNote) weeklyNotes.push(weekData.equalizationNote);

  applyMaintenance(state, weeklyCosts);

  let water = deepCopy(influent);
  const installedInOrder = getInstalledModulesInOrder(state);

  for (const moduleId of installedInOrder) {
    const module = getModuleById(moduleId);
    if (!module) continue;

    const health = state.moduleHealth[moduleId] ?? 100;
    const incomingWater = deepCopy(water);
    const stressFlags = getModuleStressFlags(module, incomingWater, weekData.eventId, health);
    const healthFactor = moduleHealthFactor(health);
    const eventFactor = buildModuleEventFactor(module, weekData.event, equalizationInstalled);

    if (stressFlags.organicOverload) {
      weeklyNotes.push("DBO elevada sobrecargo el tratamiento biologico.");
    }
    if (stressFlags.turbidityOverload) {
      weeklyNotes.push("Alta carga de turbidez afecto la filtracion.");
    }

    const overloadFactor = getOverloadFactor(stressFlags);
    const globalFactor = healthFactor * eventFactor * overloadFactor;
    processModuleWater({ water, module, state, healthFactor, eventFactor, globalFactor, weeklyNotes, weeklyCosts });

    const degradation = calculateModuleDegradation(module, stressFlags, weekData.event, equalizationInstalled);
    state.moduleHealth[moduleId] = clamp((state.moduleHealth[moduleId] ?? 100) - degradation, 0, 100);
  }

  water = normalizeWater(water);
  const compliance = evaluateAgainstNorm(water, state.normativeMode);
  const impactDelta = computeImpactDelta(water, state.normativeMode);

  weeklyCosts.total = weeklyCosts.opex + weeklyCosts.maintenance + weeklyCosts.chemical;
  state.lastWeeklyCosts = weeklyCosts;
  state.costs.opex += weeklyCosts.opex;
  state.costs.maintenance += weeklyCosts.maintenance;
  state.costs.chemical += weeklyCosts.chemical;
  state.costs.total += weeklyCosts.total;
  state.balance = state.initialBudget - state.costs.total;
  state.impactScore += impactDelta;
  if (compliance.allPass) state.complianceWeeks += 1;

  const historyRecord = {
    week: state.week,
    eventId: weekData.eventId,
    event: weekData.eventName,
    rawInfluent: weekData.rawInfluent || influent,
    influent,
    effluent: water,
    installedModules: [...installedInOrder],
    maintenance: deepCopy(state.pendingMaintenance),
    coagDose: state.weeklySettings.coagDose,
    chlorDose: state.weeklySettings.chlorDose,
    compliance: compliance.byParameter,
    complianceAll: compliance.allPass,
    impactDelta,
    impactAccumulated: state.impactScore,
    weeklyCosts,
    cumulativeCost: state.costs.total
  };
  state.history.push(historyRecord);

  const weekCompliancePct = Math.round((compliance.passCount / SIM_CONFIG.parameters.length) * 100);
  state.logs.unshift(
    `Semana ${state.week}: cumplimiento ${weekCompliancePct}% (${compliance.passCount}/${SIM_CONFIG.parameters.length}), ` +
      `impacto +${impactDelta}, costo semanal ${weeklyCosts.total.toFixed(0)}.`
  );
  for (const note of weeklyNotes) state.logs.unshift(note);

  state.week += 1;
  state.pendingWeek = null;
  if (!isSimulationComplete(state)) {
    prepareWeek(state);
  }

  return historyRecord;
}

export function getCurrentWeekSnapshot(state) {
  const pending = state.pendingWeek || prepareWeek(state);
  const last = state.history[state.history.length - 1] || null;
  return { pending, last };
}

export function getEconomicEfficiency(state) {
  const denominator = Math.max(1, state.complianceWeeks);
  const metric = state.costs.total / denominator;
  let label = "Costoso / ineficiente";
  if (metric < 11000) label = "Eficiente";
  else if (metric < 20000) label = "Aceptable";
  return { metric: Number(metric.toFixed(2)), label };
}

function asCSVValue(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replaceAll("\"", "\"\"")}"`;
  }
  return text;
}

export function exportHistoryToCSV(state) {
  const headers = [
    "semana",
    "evento",
    "modulos_activos",
    "mantenimiento",
    "dosis_coagulante_mgL",
    "dosis_cloro_mgL",
    ...SIM_CONFIG.parameters.map((p) => `infl_${p.key}`),
    ...SIM_CONFIG.parameters.map((p) => `efl_${p.key}`),
    ...SIM_CONFIG.parameters.map((p) => `cumple_${p.key}`),
    "impacto_semana",
    "impacto_acumulado",
    "costo_opex",
    "costo_mantenimiento",
    "costo_quimicos",
    "costo_total_semana",
    "costo_total_acumulado"
  ];

  const lines = [headers.join(",")];
  for (const row of state.history) {
    const maintenance = Object.entries(row.maintenance || {})
      .map(([k, v]) => `${k}:${v}`)
      .join(" | ");
    const values = [
      row.week,
      row.event,
      row.installedModules.join(" | "),
      maintenance,
      row.coagDose,
      row.chlorDose,
      ...SIM_CONFIG.parameters.map((p) => row.influent[p.key]),
      ...SIM_CONFIG.parameters.map((p) => row.effluent[p.key]),
      ...SIM_CONFIG.parameters.map((p) => (row.compliance[p.key] ? "1" : "0")),
      row.impactDelta,
      row.impactAccumulated,
      row.weeklyCosts.opex,
      row.weeklyCosts.maintenance,
      row.weeklyCosts.chemical,
      row.weeklyCosts.total,
      row.cumulativeCost
    ];
    lines.push(values.map(asCSVValue).join(","));
  }
  return lines.join("\n");
}

export function renderStateAsText(state) {
  const last = state.history[state.history.length - 1] || null;
  return JSON.stringify({
    coordinate_system: "UI layout DOM, not canvas; x increases right, y increases down.",
    screen: state.screen,
    week: state.week,
    totalWeeks: SIM_CONFIG.totalWeeks,
    pendingEvent: state.pendingWeek?.eventName || "N/A",
    installedModules: state.installedModules,
    moduleHealth: state.moduleHealth,
    doses: state.weeklySettings,
    impactScore: state.impactScore,
    balance: state.balance,
    totalCost: state.costs.total,
    historyLength: state.history.length,
    lastWeek: last
      ? {
          week: last.week,
          event: last.event,
          complianceAll: last.complianceAll,
          impactAccumulated: last.impactAccumulated
        }
      : null
  });
}
