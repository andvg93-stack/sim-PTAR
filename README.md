# PTAR EduLab

Simulador/juego serio para diseno y operacion de una PTAR en 12 semanas, orientado a Fisicoquimica Ambiental.

## Ejecucion local

1. Servir la carpeta del proyecto:

```powershell
python -m http.server 4173
```

2. Abrir en navegador:

`http://127.0.0.1:4173/index.html`

Editor de escena standalone (separado del simulador):

`http://127.0.0.1:4173/scene_editor.html`

## Flujo principal implementado

- Configuracion inicial (escenario mixto, presupuesto, norma).
- Operacion semanal por 12 semanas en interfaz de 2 columnas:
  - escena isometrica interactiva como interfaz principal,
  - panel contextual superior derecho,
  - panel fijo de acciones en la parte inferior derecha.
- Gestion de modulos desde `Equipment store` en operacion (sin fase de construccion separada).
- Operacion semanal con:
  - influente variable,
  - eventos semanales,
  - mantenimiento de equipos,
  - minijuego de coagulacion,
  - minijuego de cloracion,
  - calculo de efluente, cumplimiento, impacto y costos.
- Pantalla final con resumen tecnico-economico.
- Exportacion CSV de resultados semanales.

## Pruebas Playwright (skill develop-web-game)

Dependencias:

```powershell
npm install
npx playwright install chromium
```

Ejecucion:

```powershell
npm run test:e2e
```

Solo editor de escena:

```powershell
npm run test:scene-editor
```

Artefactos generados:

- `output/web-game-click/*` (checks de clic por selector en `?testMode=operate`)
- `output/web-game/full_flow/shot-0.png`
- `output/web-game/full_flow/state-0.json`
- `output/scene-editor/shot-final.png`
- `output/scene-editor/state-final.json`

## Notas de arte visual

La escena principal puede cargar layout/export del editor (`ptar-simulator-scene-v1`) desde:

- `output/scene-editor/ptar_simulator_scene.json`

Cuando el archivo existe y es valido, el simulador usa:

- fondo de escena exportado,
- posicion/tamano/z de sprites por `moduleId`.

Si no existe o falla la carga, usa placeholders CSS/isometricos y hotspots interactivos.
No se requiere `imagegen` para esta version de refactor UI.

## Scene Editor (nuevo)

`scene_editor.html` es una app independiente en navegador para composicion 2D:

- Workspace fijo de `1000x650`.
- 1 capa de fondo + equipos vinculados a modulos reales del simulador.
- Drag/drop, resize con handles, z-level, bloqueo, visibilidad.
- Edicion por teclado:
  - flechas: mover 1 px
  - `Shift + flechas`: mover 10 px
  - `Delete`: eliminar
  - `Ctrl + D`: duplicar
- Alta de equipos desde lista cerrada de `SIM_CONFIG.modules` + carga de imagen por modulo.
- Solo 1 item por modulo (si se vuelve a cargar, reemplaza la imagen del mismo modulo).
- Exporta/Importa JSON de escena completo (incluye imagenes en `imageData`, `moduleId` y `sceneTarget`).
- Exporta JSON opcional para consumo posterior en simulador (`ptar-simulator-scene-v1`) con enlace directo a `module:<id>`.
