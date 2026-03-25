import assert from "node:assert/strict";
import { addModule, applyEqualizationBuffer, createInitialState, getModuleOperationSnapshot, runWeek } from "../src/simulation.js";

function buildEvent(id) {
  if (id === "powerOutage") {
    return { id, name: "Corte electrico", severe: false, moduleMultiplier: { bio: 0.6, uv: 0.6 } };
  }
  if (id === "clogging") {
    return { id, name: "Colmatacion", severe: false, moduleMultiplier: { filtration: 0.5 } };
  }
  return null;
}

function buildState(modules, influentOverrides = {}, options = {}) {
  const state = createInitialState();
  for (const moduleId of modules) addModule(state, moduleId);
  Object.assign(state.moduleHealth, options.health);
  Object.assign(state.pendingMaintenance, options.maintenance);
  Object.assign(state.weeklySettings, options.weeklySettings);

  const event = buildEvent(options.eventId);
  const rawInfluent = {
    ph: 7.2,
    dbo: 320,
    sst: 280,
    turbidity: 220,
    nTotal: 42,
    pTotal: 9,
    eColi: 3e6,
    ...influentOverrides
  };
  const equalized = options.equalized ? applyEqualizationBuffer(rawInfluent) : null;
  state.pendingWeek = {
    week: state.week,
    eventId: event?.id ?? null,
    eventName: event?.name ?? "Sin evento",
    event,
    eventNote: "Escenario de prueba.",
    rawInfluent,
    influent: equalized?.influent || rawInfluent,
    equalizationApplied: Boolean(options.equalized),
    equalizationNote: equalized?.note || "",
    equalizationSummary: equalized?.summary || null
  };
  return state;
}

function getWarnings(state, moduleId) {
  const snapshot = getModuleOperationSnapshot(state, moduleId);
  assert.ok(snapshot, `No se pudo obtener snapshot para ${moduleId}`);
  return snapshot.warnings;
}

{
  const state = buildState(["activatedSludge"], { dbo: 300 });
  const warnings = getWarnings(state, "activatedSludge");
  assert.equal(warnings.organicOverload, true, "Sin pretratamiento, el biologico debe marcar sobrecarga organica.");
}

{
  const state = buildState(["primarySed", "activatedSludge"], { dbo: 300 });
  const snapshot = getModuleOperationSnapshot(state, "activatedSludge");
  assert.equal(snapshot.warnings.organicOverload, false, "El sedimentador primario debe poder quitar la alerta organica en cargas moderadas.");
  assert.ok(snapshot.incomingWater.dbo < 250, "La DBO de entrada al biologico debe quedar debajo del umbral.");
}

{
  const state = buildState(["equalization", "activatedSludge"], { dbo: 320 }, { equalized: true });
  const snapshot = getModuleOperationSnapshot(state, "activatedSludge");
  assert.equal(snapshot.warnings.organicOverload, true, "La ecualizacion sola amortigua picos, pero no debe eliminar una alerta organica si la DBO sigue alta.");
  assert.ok(snapshot.incomingWater.dbo > 250, "La DBO amortiguada por ecualizacion sola debe seguir encima del umbral de sobrecarga.");
}

{
  const state = buildState(["equalization", "primarySed", "activatedSludge"], { dbo: 320 }, { equalized: true });
  const snapshot = getModuleOperationSnapshot(state, "activatedSludge");
  assert.equal(snapshot.warnings.organicOverload, false, "Ecualizacion + sedimentacion primaria deben poder quitar la alerta organica en el influente base.");
  assert.ok(snapshot.incomingWater.dbo < 250, "La DBO a la entrada del biologico debe bajar del umbral con pretratamiento suficiente.");
}

{
  const state = buildState(["rapidFilter"], { turbidity: 220 });
  const warnings = getWarnings(state, "rapidFilter");
  assert.equal(warnings.turbidityOverload, true, "La filtracion debe marcar sobrecarga con turbidez alta directa.");
}

{
  const state = buildState(["coagFloc", "rapidFilter"], { turbidity: 220 }, { weeklySettings: { coagDose: 40 } });
  const snapshot = getModuleOperationSnapshot(state, "rapidFilter");
  assert.equal(snapshot.warnings.turbidityOverload, false, "La coagulacion adecuada debe bajar la alerta de colmatacion por carga.");
  assert.ok(snapshot.incomingWater.turbidity < 150, "La turbidez de entrada al filtro debe quedar debajo del umbral.");
}

{
  const state = buildState(["coagFloc", "rapidFilter"], { turbidity: 90 }, { eventId: "clogging", weeklySettings: { coagDose: 40 } });
  const warnings = getWarnings(state, "rapidFilter");
  assert.equal(warnings.cloggingEvent, true, "El evento de colmatacion debe alertar al filtro.");
  assert.equal(warnings.turbidityOverload, false, "El evento de colmatacion no debe depender de turbidez alta.");
}

{
  const state = buildState(["activatedSludge"], { dbo: 200 }, { eventId: "powerOutage" });
  const warnings = getWarnings(state, "activatedSludge");
  assert.equal(warnings.powerEvent, true, "El corte electrico debe alertar al tratamiento biologico.");
}

{
  const state = buildState(["primarySed"], { dbo: 200 }, { eventId: "powerOutage" });
  const warnings = getWarnings(state, "primarySed");
  assert.equal(warnings.powerEvent, false, "El corte electrico no debe alertar a unidades no electricas/no biologicas.");
}

{
  const state = buildState(["uv"], { turbidity: 10 }, { eventId: "powerOutage" });
  const warnings = getWarnings(state, "uv");
  assert.equal(warnings.powerEvent, true, "El corte electrico debe alertar a UV.");
}

{
  const state = buildState(["coagFloc"], { turbidity: 90 }, { eventId: "clogging", weeklySettings: { coagDose: 40 } });
  const warnings = getWarnings(state, "coagFloc");
  assert.equal(warnings.cloggingEvent, false, "La colmatacion no debe alertar a unidades que no son de filtracion.");
}

{
  const state = buildState(["activatedSludge"], { dbo: 200 }, { health: { activatedSludge: 35 } });
  const warnings = getWarnings(state, "activatedSludge");
  assert.equal(warnings.healthLow, true, "La salud menor a 40 debe mantenerse como alerta.");
}

{
  const state = buildState(["activatedSludge"], { dbo: 200 }, { health: { activatedSludge: 35 }, maintenance: { activatedSludge: "full" } });
  const warnings = getWarnings(state, "activatedSludge");
  assert.equal(warnings.healthLow, false, "El mantenimiento programado debe reflejar la recuperacion prevista para la semana.");
}

{
  const state = buildState(["activatedSludge"], { dbo: 300 });
  runWeek(state);
  assert.equal(state.moduleHealth.activatedSludge, 96, "La sobrecarga organica debe degradar 4 puntos al biologico.");
}

{
  const state = buildState(["primarySed", "activatedSludge"], { dbo: 300 });
  runWeek(state);
  assert.equal(state.moduleHealth.activatedSludge, 98, "Sin sobrecarga a la entrada del biologico, la degradacion debe volver al valor base.");
}

{
  const equalized = applyEqualizationBuffer({ ph: 6.3, dbo: 380, sst: 320, turbidity: 260, nTotal: 42, pTotal: 9, eColi: 3e6 });
  assert.ok(equalized.influent.ph > 6.3, "La ecualizacion debe acercar el pH al centro operativo.");
  assert.ok(equalized.influent.dbo < 380, "La ecualizacion debe amortiguar picos de DBO.");
  assert.ok(equalized.influent.turbidity < 260, "La ecualizacion debe amortiguar picos de turbidez.");
}

{
  const state = buildState(["equalization", "activatedSludge"], { dbo: 320, turbidity: 220 }, { equalized: true });
  const snapshot = getModuleOperationSnapshot(state, "activatedSludge");
  assert.ok(snapshot.incomingWater.dbo < state.pendingWeek.rawInfluent.dbo, "La DBO que llega al biologico debe quedar amortiguada por ecualizacion.");
  assert.equal(snapshot.wearProtection, true, "La ecualizacion debe activar proteccion de desgaste aguas abajo.");
}

{
  const state = buildState(["equalization", "activatedSludge"], { dbo: 320 }, { equalized: true });
  runWeek(state);
  assert.equal(state.moduleHealth.activatedSludge, 97, "Con ecualizacion, la sobrecarga debe desgastar menos al biologico.");
}

console.log("Alert logic checks OK.");
