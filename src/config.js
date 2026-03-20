export const SIM_CONFIG = {
  appName: "PTAR EduLab",
  totalWeeks: 12,
  parameters: [
    { key: "ph", label: "pH", unit: "" },
    { key: "dbo", label: "DBO", unit: "mg/L" },
    { key: "sst", label: "SST", unit: "mg/L" },
    { key: "turbidity", label: "Turbidez", unit: "NTU" },
    { key: "nTotal", label: "N total", unit: "mg/L" },
    { key: "pTotal", label: "P total", unit: "mg/L" },
    { key: "eColi", label: "E. coli", unit: "NMP/100 mL" }
  ],
  normativeModes: {
    basic: {
      name: "Basica",
      limits: { ph: [5.5, 9], dbo: 200, sst: 200, turbidity: 100, nTotal: 40, pTotal: 10, eColi: 1e6 }
    },
    standard: {
      name: "Estandar",
      limits: { ph: [6, 9], dbo: 120, sst: 100, turbidity: 40, nTotal: 25, pTotal: 5, eColi: 1e5 }
    },
    strict: {
      name: "Estricta",
      limits: { ph: [6.5, 8.5], dbo: 50, sst: 40, turbidity: 15, nTotal: 10, pTotal: 2, eColi: 1e3 }
    }
  },
  budgets: {
    ample: { name: "Amplio", initial: 420000 },
    tight: { name: "Ajustado", initial: 260000 },
    minimum: { name: "Minimo", initial: 170000 }
  },
  equalization: {
    peakShaving: {
      phCenter: 7.2,
      phDeviationRetention: 0.45,
      dboThreshold: 250,
      dboExcessRetention: 0.35,
      sstThreshold: 220,
      sstExcessRetention: 0.5,
      turbidityThreshold: 150,
      turbidityExcessRetention: 0.35
    },
    downstreamWearReduction: 1
  },
  influentBase: { ph: 7.2, dbo: 320, sst: 280, turbidity: 220, nTotal: 42, pTotal: 9, eColi: 3e6 },
  influentVariation: { ph: 0.4, dbo: 40, sst: 50, turbidity: 30, nTotal: 5, pTotal: 2, eColi: 0.3 },
  modules: [
    {
      id: "screens",
      stage: "Pretratamiento",
      name: "Rejas",
      capex: 5000,
      opex: 50,
      effects: { sst: 0.08 }
    },
    {
      id: "grit",
      stage: "Pretratamiento",
      name: "Desarenador",
      capex: 12000,
      opex: 80,
      effects: { sst: 0.12, turbidity: 0.06 }
    },
    {
      id: "equalization",
      stage: "Pretratamiento",
      name: "Ecualizacion",
      capex: 40000,
      opex: 150,
      effects: {}
    },
    {
      id: "primarySed",
      stage: "Primario",
      name: "Sedimentador primario",
      capex: 60000,
      opex: 250,
      effects: { sst: 0.35, dbo: 0.2, turbidity: 0.25, pTotal: 0.08 },
      tags: ["sedimentation"]
    },
    {
      id: "activatedSludge",
      stage: "Secundario",
      name: "Lodos activados",
      capex: 120000,
      opex: 700,
      effects: { dbo: 0.7, nTotal: 0.25, sst: 0.1 },
      tags: ["bio"]
    },
    {
      id: "trickling",
      stage: "Secundario",
      name: "Filtro percolador",
      capex: 85000,
      opex: 450,
      effects: { dbo: 0.55, nTotal: 0.12 },
      tags: ["bio"]
    },
    {
      id: "aeratedLagoon",
      stage: "Secundario",
      name: "Laguna aireada",
      capex: 70000,
      opex: 300,
      effects: { dbo: 0.45, nTotal: 0.1 },
      tags: ["bio"]
    },
    {
      id: "coagFloc",
      stage: "Terciario",
      name: "Coagulacion-floculacion",
      capex: 45000,
      opex: 0,
      effects: { sst: 0.3, turbidity: 0.55, pTotal: 0.25 },
      tags: ["coag"]
    },
    {
      id: "rapidFilter",
      stage: "Terciario",
      name: "Filtracion rapida",
      capex: 50000,
      opex: 120,
      effects: { sst: 0.2, turbidity: 0.45 },
      tags: ["filtration"]
    },
    {
      id: "npRemoval",
      stage: "Terciario",
      name: "Remocion N/P",
      capex: 95000,
      opex: 500,
      effects: { nTotal: 0.45, pTotal: 0.35 }
    },
    {
      id: "chlorination",
      stage: "Desinfeccion",
      name: "Cloracion",
      capex: 25000,
      opex: 0,
      effects: { eColi: 0.9 },
      tags: ["chlorine"]
    },
    {
      id: "uv",
      stage: "Desinfeccion",
      name: "UV",
      capex: 60000,
      opex: 180,
      effects: { eColi: 0.95 },
      tags: ["uv"]
    }
  ],
  treatmentOrder: [
    "screens",
    "grit",
    "equalization",
    "primarySed",
    "activatedSludge",
    "trickling",
    "aeratedLagoon",
    "coagFloc",
    "rapidFilter",
    "npRemoval",
    "chlorination",
    "uv"
  ],
  events: [
    {
      id: "heavyRain",
      name: "Lluvia intensa",
      severe: true,
      additive: { sst: 80, turbidity: 70, dbo: -20 },
      moduleMultiplier: { sedimentation: 0.82, chlorine: 0.9, uv: 0.88 }
    },
    {
      id: "industrialShock",
      name: "Choque industrial",
      severe: true,
      additiveDynamic: true,
      moduleMultiplier: { coag: 0.82, bio: 0.84 }
    },
    {
      id: "powerOutage",
      name: "Corte electrico",
      severe: false,
      additive: {},
      moduleMultiplier: { bio: 0.6, uv: 0.6 }
    },
    {
      id: "clogging",
      name: "Colmatacion",
      severe: false,
      additive: {},
      moduleMultiplier: { filtration: 0.5 }
    }
  ],
  maintenance: {
    none: { label: "Sin mantenimiento", cost: 0, boost: 0 },
    basic: { label: "Basico", cost: 100, boost: 8 },
    full: { label: "Completo", cost: 250, boost: 18 }
  },
  coagulationJarTest: {
    doses: [0, 20, 40, 60, 80],
    turbidityRemoval: { 0: 0, 20: 0.25, 40: 0.55, 60: 0.65, 80: 0.68 },
    costs: { 0: 0, 20: 120, 40: 240, 60: 360, 80: 520 }
  },
  chlorinationTest: {
    doses: [0.5, 1, 2, 3, 5],
    eColiReduction: { 0.5: 0.6, 1: 0.8, 2: 0.9, 3: 0.94, 5: 0.96 },
    costs: { 0.5: 40, 1: 70, 2: 120, 3: 180, 5: 260 }
  },
  glossary: [
    ["DBO", "Demanda Bioquimica de Oxigeno: indica materia organica biodegradable."],
    ["SST", "Solidos Suspendidos Totales: particulas en suspension que afectan clarificacion."],
    ["Turbidez", "Medida de opacidad del agua en NTU; alta turbidez perjudica desinfeccion."],
    ["N total", "Nitrogeno total; concentraciones altas favorecen eutrofizacion."],
    ["P total", "Fosforo total; parametro clave en control de eutrofizacion."],
    ["E. coli", "Indicador microbiologico de contaminacion fecal en agua."],
    ["Coagulacion", "Proceso quimico para aglomerar particulas y facilitar remocion."],
    ["Cloracion", "Desinfeccion con cloro; depende de demanda y calidad del agua."],
    ["UV", "Radiacion ultravioleta para inactivar microorganismos; sensible a turbidez."],
    ["Lodos activados", "Tratamiento biologico aerobio para remover materia organica."]
  ]
};

export function getModuleById(id) {
  return SIM_CONFIG.modules.find((m) => m.id === id);
}
