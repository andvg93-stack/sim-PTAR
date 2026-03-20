# Especificación completa para Codex — Simulador PTAR EduLab

## 1. Objetivo general

Crear un simulador/juego serio usable desde el navegador para un curso de Fisicoquímica Ambiental.  
El simulador debe permitir que el estudiante diseñe y opere una planta de tratamiento de aguas residuales (PTAR) en un escenario mixto, con seguimiento semanal durante 12 semanas, tomando decisiones de operación, mantenimiento y dosificación de químicos a partir de minijuegos de laboratorio.

El foco principal no es la química avanzada ni la optimización económica, sino la comprensión de relaciones causa–efecto entre:
- parámetros fisicoquímicos del agua,
- procesos de tratamiento,
- condiciones de operación,
- eventos externos,
- cumplimiento de objetivos ambientales.

---

## 2. Requisitos generales de implementación

- La aplicación debe ser **usable desde el navegador**.
- Puede construirse con uno o varios archivos.
- No es obligatorio que sea un solo archivo HTML.
- Puede implementarse como aplicación web frontend simple, SPA o estructura equivalente, siempre que sea fácil de desplegar posteriormente en un servidor.
- Debe priorizarse:
  - claridad visual,
  - usabilidad,
  - estabilidad,
  - modularidad del código.

### Recomendación técnica
Codex puede elegir libremente la arquitectura frontend más adecuada, siempre que:
- corra bien en navegador moderno de escritorio,
- sea fácil de alojar en un servidor,
- mantenga una estructura limpia y mantenible.

---

## 3. Herramientas obligatorias

### 3.1 Testing
Se debe usar **`$playwright-interactive`** para hacer el testing de la aplicación en navegador.

El testing debe verificar, como mínimo:
- carga correcta de la app,
- flujo de selección de escenario,
- construcción de la planta,
- ejecución de una semana,
- apertura y uso de los minijuegos de laboratorio,
- actualización de resultados de calidad del agua,
- visualización del estado de módulos,
- generación del resumen final.

### 3.2 Arte visual
Se debe usar **`$imagegen`** para crear todo el arte visual necesario del simulador.

Esto incluye, como mínimo:
- módulos de planta ilustrados,
- fondo o elementos del río receptor,
- íconos o ilustraciones de laboratorio,
- piezas visuales del flujo de agua,
- recursos gráficos coherentes con la identidad visual del simulador.

El arte debe ser consistente con una estética:
- educativa,
- moderna,
- técnica pero amigable,
- no infantil,
- no excesivamente realista.

---

## 4. Nombre y estilo del simulador

### Nombre
**PTAR EduLab**

### Dirección visual
“Simulador educativo moderno con estética de planta ilustrada”

### Sensación buscada
El estudiante debe sentir que está:
- tomando decisiones reales de ingeniería,
- operando una planta comprensible,
- interpretando datos y resultados,
- aprendiendo mediante visualización y retroalimentación.

### Evitar
- estilo caricaturesco infantil,
- hiperrealismo innecesario,
- interfaz tipo hoja de cálculo.

---

## 5. Propósito pedagógico

El simulador debe aportar a los objetivos del curso al permitir que el estudiante:
- entienda cómo diferentes módulos afectan distintos parámetros del agua,
- relacione calidad del afluente con desempeño de la PTAR,
- observe dependencias entre procesos,
- realice ajustes operativos con base en análisis simples,
- tome decisiones fundamentadas sin requerir formulación fisicoquímica avanzada.

No debe depender de conocimientos avanzados de equilibrio químico, especiación o termodinámica formal.

---

## 6. Mecánica general del juego

### Escenario
- Tipo: **mixto**
- Duración: **12 semanas**
- El estudiante diseña una PTAR y luego la opera semana a semana.

### Lógica principal
Cada semana ocurre lo siguiente:
1. se genera el agua influente del escenario,
2. puede ocurrir un evento externo,
3. el agua atraviesa el tren de tratamiento,
4. el estudiante ajusta operación y mantenimiento,
5. si aplica, realiza minijuegos de laboratorio para determinar dosis químicas,
6. se calcula la calidad del efluente,
7. se registra cumplimiento e impacto ambiental,
8. se actualizan costos y estado de equipos.

---

## 7. Presupuesto y costos

### Regla principal
El dinero **no debe bloquear acciones**.

### Comportamiento esperado
- El estudiante inicia con saldo positivo.
- Hay CAPEX, OPEX y costos de químicos.
- El estudiante puede quedar en números rojos.
- No debe haber bloqueos de compras, mantenimiento u operación por falta de dinero.
- Al final solo debe mostrarse un análisis de eficiencia del uso de recursos.

### Propósito
El presupuesto es una métrica informativa, no el eje del juego.

---

## 8. Parámetros del agua

La simulación debe usar estos 7 parámetros:

1. **pH**
2. **DBO**
3. **SST**
4. **Turbidez**
5. **N total**
6. **P total**
7. **E. coli**

Se deben mostrar en UI con unidades claras.

---

## 9. Límites de calidad del efluente (modos normativos)

Implementar 3 modos configurables.

| Parámetro | Básica | Estándar | Estricta |
|---|---:|---:|---:|
| pH | 5.5–9 | 6–9 | 6.5–8.5 |
| DBO (mg/L) | 200 | 120 | 50 |
| SST (mg/L) | 200 | 100 | 40 |
| Turbidez (NTU) | 100 | 40 | 15 |
| N total (mg/L) | 40 | 25 | 10 |
| P total (mg/L) | 10 | 5 | 2 |
| E. coli (NMP/100 mL) | 1e6 | 1e5 | 1e3 |

Estos valores pueden quedar configurados en un archivo editable o estructura de datos clara.

---

## 10. Influyente base del escenario mixto

Valores base:

| Parámetro | Valor |
|---|---:|
| pH | 7.2 |
| DBO | 320 mg/L |
| SST | 280 mg/L |
| Turbidez | 220 NTU |
| N total | 42 mg/L |
| P total | 9 mg/L |
| E. coli | 3e6 |

### Variación natural semanal sugerida
- pH ± 0.4
- DBO ± 40
- SST ± 50
- Turbidez ± 30
- N ± 5
- P ± 2
- E. coli ± 30 %

Debe sentirse dinámico pero no caótico.

---

## 11. Eventos semanales

Eventos a implementar:

### 11.1 Lluvia intensa
- SST +80
- Turbidez +70
- DBO -20
- Aumenta dificultad de sedimentación y desinfección

### 11.2 Choque industrial
- pH -1.2 o +1
- DBO +120
- Puede aumentar SST o turbidez
- Afecta operación de coagulación y tratamiento biológico

### 11.3 Corte eléctrico
- eficiencia de lodos activados y UV × 0.6

### 11.4 Colmatación
- filtración eficiencia × 0.5

### Probabilidad sugerida
Aproximadamente 25 % por semana, con control para no volver el sistema injusto.

---

## 12. Módulos del sistema

### 12.1 Pretratamiento
#### Rejas
- CAPEX: 5000
- OPEX semanal: 50
- Efecto: SST -8 %

#### Desarenador
- CAPEX: 12000
- OPEX semanal: 80
- Efecto: SST -12 %, turbidez -6 %

#### Ecualización
- CAPEX: 40000
- OPEX semanal: 150
- Efecto: reduce impacto de eventos 60 %

### 12.2 Primario
#### Sedimentador primario
- CAPEX: 60000
- OPEX semanal: 250
- Efectos:
  - SST -35 %
  - DBO -20 %
  - turbidez -25 %
  - P -8 %

### 12.3 Secundario
#### Lodos activados
- CAPEX: 120000
- OPEX semanal: 700
- Efectos:
  - DBO -70 %
  - N -25 %
  - SST -10 %
- Si hay corte eléctrico o sobrecarga, debe degradarse notablemente.

#### Filtro percolador
- CAPEX: 85000
- OPEX semanal: 450
- Efectos:
  - DBO -55 %
  - N -12 %

#### Laguna aireada
- CAPEX: 70000
- OPEX semanal: 300
- Efectos:
  - DBO -45 %
  - N -10 %

### Regla transversal biológica
Si DBO > 250 en el influente al tratamiento biológico:
- reducir eficiencia 10–15 %

### 12.4 Terciario
#### Coagulación–floculación
- CAPEX: 45000
- OPEX fijo: 0
- Efectos base:
  - SST -30 %
  - turbidez -55 %
  - P -25 %
- El costo real depende de la dosis elegida en laboratorio.

#### Filtración rápida
- CAPEX: 50000
- OPEX semanal: 120
- Efectos:
  - SST -20 %
  - turbidez -45 %
- Debe sufrir colmatación si la carga previa es alta o si no se mantiene.

#### Remoción N/P
- CAPEX: 95000
- OPEX semanal: 500
- Efectos:
  - N -45 %
  - P -35 %

### 12.5 Desinfección
#### Cloración
- CAPEX: 25000
- OPEX fijo: 0
- Efecto base:
  - E. coli -90 %
- Costo depende de dosis.

#### UV
- CAPEX: 60000
- OPEX semanal: 180
- Efecto base:
  - E. coli -95 %
- Debe depender de turbidez y energía.

### Dependencia clave de desinfección
Si turbidez > 40 NTU:
- UV eficiencia × 0.4
- Cloro eficiencia × 0.7

---

## 13. Estado de los equipos y mantenimiento

Cada módulo debe tener un estado entre 0 y 100.

### Degradación sugerida
- operación normal: -2 por semana
- sobrecarga: -4 por semana
- evento fuerte: -6 por semana

### Mantenimiento
#### Básico
- costo: 100
- efecto: +8 estado

#### Completo
- costo: 250
- efecto: +18 estado

### Penalizaciones por estado
- si estado < 40: eficiencia × 0.8
- si estado < 15: eficiencia × 0.5

El mantenimiento debe ser una acción semanal visible.

---

## 14. Minijuego de laboratorio: coagulación

Este minijuego debe representar una “prueba de jarras” simplificada.

### Requisitos de UX
- modal o pantalla superpuesta
- 3 a 5 vasos visibles
- el estudiante selecciona dosis
- se ejecuta mezcla/decantación
- se muestran resultados comparables

### Dosis sugeridas
- 0
- 20
- 40
- 60
- 80 mg/L

### Efecto base en remoción de turbidez

| Dosis | Remoción turbidez |
|---|---:|
| 0 | 0 % |
| 20 | 25 % |
| 40 | 55 % |
| 60 | 65 % |
| 80 | 68 % |

### Ajustes
- si turbidez inicial > 200: +10 % eficiencia
- si turbidez inicial < 50: sobredosificación, eficiencia -10 %

### Efectos de sobredosis
- SST +5 %
- costo químico más alto
- opcional: ligera afectación de pH

### Costos del coagulante

| Dosis | Costo semanal |
|---|---:|
| 20 | 120 |
| 40 | 240 |
| 60 | 360 |
| 80 | 520 |

### Resultado esperado del minijuego
El estudiante debe elegir una dosis buscando compromiso entre:
- buena remoción,
- no generar exceso de lodos,
- no sobredosificar.

---

## 15. Minijuego de laboratorio: cloración

Debe representar una prueba simplificada de demanda de cloro.

### Requisitos de UX
- modal simple
- mostrar turbidez del efluente
- mostrar DBO residual
- seleccionar dosis
- mostrar resultado estimado

### Dosis sugeridas
- 0.5
- 1
- 2
- 3
- 5 mg/L

### Remoción base de E. coli

| Dosis | Reducción |
|---|---:|
| 0.5 | 60 % |
| 1 | 80 % |
| 2 | 90 % |
| 3 | 94 % |
| 5 | 96 % |

### Interferencias
- si turbidez > 50: eficiencia × 0.75
- si DBO > 120: eficiencia × 0.85

### Costos

| Dosis | Costo |
|---|---:|
| 0.5 | 40 |
| 1 | 70 |
| 2 | 120 |
| 3 | 180 |
| 5 | 260 |

La lógica debe mostrar que desinfección depende de la calidad del agua previa.

---

## 16. Índice de impacto ambiental

Debe existir una métrica acumulativa del impacto al río.

### Regla sugerida por parámetro incumplido
- exceso leve: +2
- exceso medio: +5
- exceso alto: +10

### Escala final
- 0–20: excelente
- 21–40: aceptable
- 41–60: impacto moderado
- 61–100: impacto alto

No debe haber “inspección de autoridad”.

---

## 17. Métrica final de eficiencia económica

Debe calcularse solo como indicador informativo.

Una opción:

`costo_total / semanas_en_cumplimiento`

Clasificación:
- bajo: eficiente
- medio: aceptable
- alto: costoso / ineficiente

No debe usarse para bloquear acciones.

---

## 18. Interfaz principal (estructura final)

La app debe tener un diseño de **3 columnas** en escritorio.

### Estructura general
1. **Panel izquierdo**
   - módulos instalados
   - estado de equipos
   - mantenimiento
   - acceso a laboratorio
   - químicos de la semana

2. **Panel central**
   - planta ilustrada
   - flujo visual del agua
   - módulos conectados
   - agua cambiando de color
   - río receptor

3. **Panel derecho**
   - tabla influente vs efluente
   - semáforos de cumplimiento
   - resumen normativo
   - decisiones semanales
   - ejecución de semana

4. **Header**
   - nombre del simulador
   - semana
   - evento
   - cumplimiento global
   - impacto ambiental
   - costos acumulados

5. **Footer**
   - bitácora
   - explicación automática
   - tendencias
   - exportar resultados
   - ayuda / glosario

---

## 19. Pantallas y flujo de navegación

### 19.1 Pantalla de inicio
Debe permitir elegir:
- escenario: mixto
- presupuesto: amplio / ajustado / mínimo
- norma: básica / estándar / estricta

### 19.2 Pantalla de construcción
- tienda de módulos
- drag & drop o mecanismo muy claro de agregar módulos
- visualización del tren de tratamiento
- resumen de costos estimados

### 19.3 Pantalla de operación semanal
- planta animada
- resultados de calidad
- decisiones de mantenimiento
- acceso a laboratorios
- ejecutar semana

### 19.4 Pantallas modales de laboratorio
- coagulación
- cloro

### 19.5 Pantalla final
- semanas cumplidas
- impacto ambiental
- estado promedio de equipos
- uso total de recursos
- gráficas finales
- exportación de resultados

---

## 20. Diseño visual y comportamiento

### Estilo
- moderno
- educativo
- técnico pero accesible

### Paleta orientativa
- azul: agua / información principal
- verde: cumplimiento
- amarillo: alerta
- rojo: incumplimiento o deterioro
- gris / petróleo: estructura técnica

### Visualización del agua
El color del agua debe cambiar con la calidad:
- marrón oscuro: alta turbidez
- gris/marrón: alta carga
- azul opaco: intermedio
- azul claro: buena calidad

### Río receptor
Debe reflejar visualmente el desempeño:
- agua clara y peces si la calidad mejora,
- agua más oscura y menos vida si hay mal desempeño.

---

## 21. Explicación automática y capa didáctica

El simulador debe incluir una bitácora o sección de interpretación automática.

Ejemplos:
- “La turbidez alta redujo la efectividad del UV.”
- “La DBO elevada sobrecargó el sistema biológico.”
- “La coagulación mejoró el desempeño de filtración y desinfección.”

Debe ayudar a interpretar resultados sin usar ecuaciones avanzadas.

También debe incluir un glosario simple para:
- DBO,
- SST,
- turbidez,
- N total,
- P total,
- E. coli,
- coagulación,
- cloración,
- UV,
- lodos activados, etc.

---

## 22. Arquitectura lógica sugerida

Codex puede organizar internamente el código como quiera, pero idealmente debería separar:

- datos/configuración del juego,
- lógica de módulos,
- generación de eventos,
- motor semanal de simulación,
- minijuegos de laboratorio,
- estado UI,
- render de planta,
- exportación de resultados.

El código debe ser limpio y fácil de modificar.

---

## 23. Exportación de resultados

Implementar:
- exportación CSV con resultados semanales,
- idealmente resumen de decisiones tomadas.

El CSV debería incluir:
- semana,
- evento,
- valores de influente,
- valores de efluente,
- módulos activos,
- mantenimiento realizado,
- dosis de coagulante,
- dosis de cloro,
- cumplimiento por parámetro.

---

## 24. Testing mínimo obligatorio con `$playwright-interactive`

Codex debe automatizar pruebas que cubran:

1. carga inicial del simulador,
2. selección de configuración inicial,
3. acceso a pantalla de construcción,
4. instalación de módulos básicos,
5. inicio de operación,
6. apertura de minijuego de coagulación,
7. selección y aplicación de dosis,
8. apertura de minijuego de cloro,
9. ejecución de una semana,
10. verificación de actualización de resultados,
11. visualización de resumen final.

Si la app usa múltiples pantallas o rutas, las pruebas deben adaptarse.

---



## 26. Criterios de calidad del entregable

La versión que Codex produzca debe:
- ser funcional en navegador,
- verse bien en escritorio,
- ser clara para estudiantes,
- ser modular,
- incluir testing,
- tener arte visual consistente,
- implementar todas las mecánicas principales descritas,
- priorizar jugabilidad y valor educativo.

---

## 27. Prioridad de fidelidad

Si hay que priorizar, hacerlo en este orden:

1. flujo general funcional,
2. construcción de planta,
3. simulación semanal,
4. minijuegos de laboratorio,
5. claridad de UI,
6. explicación automática,
7. animaciones y refinamientos visuales.

No sacrificar la jugabilidad por detalle visual excesivo.

---

## 28. Entregable esperado de Codex

Se espera que Codex entregue:
- la aplicación completa lista para ejecutar en navegador,
- estructura de archivos clara,
- tests con `$playwright-interactive`,
- instrucciones básicas de ejecución local,
- código suficientemente limpio para subir luego a un servidor.

