from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "output" / "pdf"
TMP_DIR = ROOT / "tmp" / "pdfs"
OUTPUT_PATH = OUTPUT_DIR / "guia_funcionamiento_simulador_ptar_edulab.pdf"

IMG_MAIN = ROOT / "output" / "web-game-click" / "01_parameters" / "shot-0.png"
IMG_DETAIL = ROOT / "output" / "web-game-click" / "04_module_detail" / "shot-0.png"
IMG_STORE = ROOT / "output" / "manual-checks" / "sim-store-popup.png"
IMG_FINAL = ROOT / "output" / "web-game" / "full_flow" / "shot-0.png"


def make_styles():
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="DocTitle",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=24,
            leading=28,
            textColor=colors.HexColor("#123042"),
            alignment=TA_LEFT,
            spaceAfter=12,
        )
    )
    styles.add(
        ParagraphStyle(
            name="DocSubtitle",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=11,
            leading=15,
            textColor=colors.HexColor("#3a5b6f"),
            spaceAfter=8,
        )
    )
    styles.add(
        ParagraphStyle(
            name="SectionTitle",
            parent=styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=19,
            textColor=colors.HexColor("#0f4562"),
            spaceBefore=8,
            spaceAfter=8,
        )
    )
    styles.add(
        ParagraphStyle(
            name="SmallNote",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=8.6,
            leading=11,
            textColor=colors.HexColor("#4f6777"),
            alignment=TA_CENTER,
            spaceBefore=4,
            spaceAfter=6,
        )
    )
    styles.add(
        ParagraphStyle(
            name="BodyWide",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#213d4f"),
            spaceAfter=6,
        )
    )
    styles.add(
        ParagraphStyle(
            name="BulletBody",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#213d4f"),
            leftIndent=12,
            bulletIndent=0,
            spaceAfter=4,
        )
    )
    styles.add(
        ParagraphStyle(
            name="CardText",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#213d4f"),
        )
    )
    styles.add(
        ParagraphStyle(
            name="TableCell",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=8.4,
            leading=10.2,
            textColor=colors.HexColor("#213d4f"),
            spaceAfter=0,
            spaceBefore=0,
        )
    )
    styles.add(
        ParagraphStyle(
            name="TableHeader",
            parent=styles["BodyText"],
            fontName="Helvetica-Bold",
            fontSize=8.4,
            leading=10.2,
            textColor=colors.HexColor("#123042"),
            spaceAfter=0,
            spaceBefore=0,
        )
    )
    return styles


def scaled_image(path: Path, max_width_cm: float, max_height_cm: float):
    img = Image(str(path))
    width = max_width_cm * cm
    height = max_height_cm * cm
    img._restrictSize(width, height)
    return img


def build_table(data, col_widths, styles, header_bg="#dfeef7", body_bg="#fbfdff", font_size=8.7):
    wrapped = []
    for row_index, row in enumerate(data):
        style = styles["TableHeader"] if row_index == 0 else styles["TableCell"]
        wrapped.append([Paragraph(str(cell), style) for cell in row])

    table = Table(wrapped, colWidths=col_widths, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(header_bg)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#123042")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), font_size),
                ("LEADING", (0, 0), (-1, -1), font_size + 2),
                ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor(body_bg)),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#b7d0df")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return table


def page_footer(canvas, doc):
    canvas.saveState()
    width, _height = A4
    canvas.setStrokeColor(colors.HexColor("#b7d0df"))
    canvas.line(doc.leftMargin, 1.35 * cm, width - doc.rightMargin, 1.35 * cm)
    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(colors.HexColor("#557184"))
    canvas.drawString(doc.leftMargin, 0.9 * cm, "PTAR EduLab - Guia de funcionamiento del simulador")
    canvas.drawRightString(width - doc.rightMargin, 0.9 * cm, f"Pagina {doc.page}")
    canvas.restoreState()


def paragraph(text, style):
    return Paragraph(text.replace("\n", "<br/>"), style)


def bullets(items, style):
    out = []
    for item in items:
        out.append(Paragraph(item, style, bulletText="-"))
    return out


def build_story():
    styles = make_styles()
    story = []

    story.append(paragraph("PTAR EduLab", styles["DocTitle"]))
    story.append(
        paragraph(
            "Guia en PDF para explicar el funcionamiento completo del simulador educativo de operacion y diseno de una PTAR.",
            styles["DocSubtitle"],
        )
    )
    story.append(
        paragraph(
            "Este documento describe que hace la aplicacion, como se usa, que decisiones toma el estudiante, como se procesan las alertas y que resultados produce al final de las 12 semanas.",
            styles["BodyWide"],
        )
    )
    story.append(Spacer(1, 0.2 * cm))
    story.append(scaled_image(IMG_MAIN, 17.7, 9.8))
    story.append(
        paragraph(
            "Vista principal actual: escena completa, barra de herramientas dentro de la planta y metricas operativas en el borde inferior.",
            styles["SmallNote"],
        )
    )

    story.append(paragraph("1. Proposito del simulador", styles["SectionTitle"]))
    story.append(
        paragraph(
            "PTAR EduLab es un simulador para cursos de Fisicoquimica Ambiental. El objetivo no es optimizar una planta real con detalle de ingenieria fina, sino ayudar al estudiante a comprender relaciones causa-efecto entre la calidad del agua, el tren de tratamiento, los eventos semanales, la operacion, el mantenimiento y el cumplimiento ambiental.",
            styles["BodyWide"],
        )
    )
    story.extend(
        bullets(
            [
                "El escenario es mixto y dura <b>12 semanas</b>.",
                "El usuario define presupuesto inicial y modo normativo antes de empezar.",
                "Durante la simulacion puede instalar o retirar modulos, programar mantenimiento, revisar parametros, exportar resultados y ejecutar la siguiente semana.",
                "El dinero no bloquea acciones: puede haber balance negativo, pero la simulacion sigue funcionando.",
            ],
            styles["BulletBody"],
        )
    )

    story.append(paragraph("2. Estructura general de uso", styles["SectionTitle"]))
    story.extend(
        bullets(
            [
                "<b>Pantalla inicial:</b> seleccion de escenario, presupuesto y severidad normativa.",
                "<b>Pantalla de operacion:</b> una escena isometrica a pantalla completa con toolbar interno, equipos seleccionables y acceso al rio receptor.",
                "<b>Ventanas auxiliares:</b> parametros, mantenimiento, quimicos, resumen, tienda, exportacion CSV y glosario.",
                "<b>Modal dentro de escena:</b> detalle del equipo seleccionado y laboratorios de dosificacion cuando corresponde.",
                "<b>Pantalla final:</b> resumen tecnico-economico de las 12 semanas con historial y opcion de exportar CSV.",
            ],
            styles["BulletBody"],
        )
    )

    story.append(paragraph("3. Interfaz de operacion", styles["SectionTitle"]))
    story.append(
        paragraph(
            "La escena central funciona como el tablero principal del simulador. Todo lo importante para operar se concentra ahi: acciones, lectura del estado, seleccion de equipos y acceso al receptor ambiental.",
            styles["BodyWide"],
        )
    )
    ui_table = build_table(
        [
            ["Elemento", "Funcion"],
            ["Botones superiores dentro de escena", "Abren vistas de parametros, mantenimiento, quimicos, resumen, tienda, exportacion y glosario."],
            ["Boton verde de ejecutar semana", "Avanza la simulacion y procesa agua, costos, salud de equipos, impacto y cumplimiento."],
            ["Equipos del escenario", "Cada equipo se puede seleccionar para ver su detalle operativo y sus alertas."],
            ["Rio receptor", "Muestra el estado del impacto ambiental asociado al efluente."],
            ["Barra inferior de metricas", "Resume semana, evento, cumplimiento, impacto y costos acumulados."],
        ],
        [4.5 * cm, 12.2 * cm],
        styles,
    )
    story.append(ui_table)
    story.append(Spacer(1, 0.2 * cm))
    story.append(scaled_image(IMG_DETAIL, 17.2, 8.8))
    story.append(
        paragraph(
            "Ejemplo de detalle de equipo dentro del modal sobre la escena: muestra etapa, estado, mantenimiento programado, efectos, desgaste proyectado y alertas activas.",
            styles["SmallNote"],
        )
    )

    story.append(PageBreak())

    story.append(paragraph("4. Parametros de calidad del agua", styles["SectionTitle"]))
    story.append(
        paragraph(
            "El simulador trabaja con siete parametros: pH, DBO, SST, turbidez, N total, P total y E. coli. La calidad del afluente cambia semana a semana, y luego se compara con la calidad del efluente al terminar el tren de tratamiento.",
            styles["BodyWide"],
        )
    )
    water_table = build_table(
        [
            ["Parametro", "Rol en el simulador"],
            ["pH", "Afecta estabilidad operativa y cumplimiento en todos los modos normativos."],
            ["DBO", "Representa la carga organica biodegradable y es clave para alertas de sobrecarga en biologicos."],
            ["SST", "Relacionada con remocion fisica, sedimentacion y filtracion."],
            ["Turbidez", "Condiciona filtracion y desinfeccion."],
            ["N total", "Sirve para evaluar remocion de nutrientes."],
            ["P total", "Complementa la lectura de eutrofizacion y tratamiento terciario."],
            ["E. coli", "Indicador microbiologico de desinfeccion y seguridad del efluente."],
        ],
        [3.2 * cm, 13.5 * cm],
        styles,
    )
    story.append(water_table)
    story.append(Spacer(1, 0.25 * cm))
    story.append(
        paragraph(
            "El influente base del escenario mixto parte de una DBO de 320 mg/L, SST de 280 mg/L y turbidez de 220 NTU, con variacion semanal y eventos externos. Por eso la planta necesita pretratamiento y, en muchos casos, combinaciones de modulos para evitar alertas persistentes.",
            styles["BodyWide"],
        )
    )

    story.append(paragraph("5. Tren de tratamiento y modulos disponibles", styles["SectionTitle"]))
    modules_table = build_table(
        [
            ["Etapa", "Modulo", "Funcion principal"],
            ["Pretratamiento", "Rejas / Desarenador / Ecualizacion", "Reducen carga gruesa y amortiguan picos del influente antes del tratamiento principal."],
            ["Primario", "Sedimentador primario", "Remueve SST, turbidez y una fraccion de DBO y P total."],
            ["Secundario", "Lodos activados / Filtro percolador / Laguna aireada", "Remueven carga organica y, en parte, nutrientes."],
            ["Terciario", "Coagulacion-floculacion / Filtracion rapida / Remocion N-P", "Mejoran claridad, reducen nutrientes y estabilizan calidad del efluente."],
            ["Desinfeccion", "Cloracion / UV", "Disminuyen E. coli antes de la descarga al receptor."],
        ],
        [2.6 * cm, 5.0 * cm, 9.1 * cm],
        styles,
        font_size=8.1,
    )
    story.append(modules_table)
    story.append(Spacer(1, 0.2 * cm))
    story.append(scaled_image(IMG_STORE, 17.0, 13.0))
    story.append(
        paragraph(
            "La tienda de equipos permite instalar o retirar modulos. Cada tarjeta muestra etapa, CAPEX, OPEX semanal y estado actual (installed o available).",
            styles["SmallNote"],
        )
    )
    story.append(
        paragraph(
            "La tienda funciona como la puerta de entrada al armado del tren de tratamiento. Desde aqui se puede construir una planta minima o una configuracion mas robusta, comparando costo y efecto esperado de cada modulo.",
            styles["BodyWide"],
        )
    )
    story.extend(
        bullets(
            [
                "Instalar solo una parte del tren deja alertas y brechas de cumplimiento visibles durante la simulacion.",
                "Agregar sedimentacion primaria o ecualizacion puede cambiar de forma importante la carga que reciben los modulos biologicos.",
                "La decision de compra siempre queda registrada en el costo total acumulado y afecta la lectura final de eficiencia economica.",
            ],
            styles["BulletBody"],
        )
    )

    story.append(PageBreak())

    story.append(paragraph("6. Ciclo semanal de simulacion", styles["SectionTitle"]))
    story.extend(
        bullets(
            [
                "<b>1. Preparacion de semana:</b> se genera el influente con variacion natural y se evalua si ocurre un evento externo.",
                "<b>2. Ajuste por ecualizacion:</b> si este modulo esta instalado, el simulador amortigua picos de pH, DBO, SST y turbidez antes de seguir aguas abajo.",
                "<b>3. Configuracion del usuario:</b> se pueden programar acciones de mantenimiento y revisar dosificaciones activas.",
                "<b>4. Paso por el tren de tratamiento:</b> el agua recorre los modulos instalados siguiendo el orden definido por el simulador.",
                "<b>5. Calculo de alertas y desgaste:</b> cada modulo evalua su carga de entrada, eventos activos y salud proyectada.",
                "<b>6. Resultado semanal:</b> se calcula calidad del efluente, cumplimiento normativo, impacto ambiental, costos y estado de equipos.",
            ],
            styles["BulletBody"],
        )
    )

    story.append(paragraph("7. Eventos y alertas operativas", styles["SectionTitle"]))
    story.append(
        paragraph(
            "El simulador incluye eventos y banderas de alerta para que el estudiante interprete el sistema como una planta que cambia con el tiempo. Las alertas no son solo decorativas: tambien aumentan desgaste o reducen eficiencia.",
            styles["BodyWide"],
        )
    )
    alerts_table = build_table(
        [
            ["Alerta o evento", "Cuando aparece", "Efecto practico"],
            ["Sobrecarga organica", "Cuando un modulo biologico recibe agua con DBO superior al umbral interno.", "Reduce eficiencia biologica y eleva desgaste."],
            ["Riesgo de colmatacion", "Cuando filtracion recibe turbidez alta o ocurre un evento de clogging.", "Reduce desempeno del filtro y acelera deterioro."],
            ["Evento electrico", "Durante power outage en biologicos o UV.", "Baja la eficiencia de esos modulos."],
            ["Salud baja", "Cuando la salud proyectada del equipo cae por debajo del umbral interno.", "Anticipa menor desempeno y necesidad de mantenimiento."],
        ],
        [3.7 * cm, 6.2 * cm, 7.1 * cm],
        styles,
        font_size=8.0,
    )
    story.append(alerts_table)
    story.append(Spacer(1, 0.2 * cm))
    story.append(
        paragraph(
            "Importante: las alertas se calculan con el agua que realmente entra a cada modulo, no con el influente bruto sin tratamiento. Por eso una buena configuracion previa puede eliminar algunas alertas, mientras que otras se mantienen si la carga sigue siendo alta.",
            styles["BodyWide"],
        )
    )

    story.append(paragraph("8. Mantenimiento, costos y laboratorios", styles["SectionTitle"]))
    story.extend(
        bullets(
            [
                "El mantenimiento puede programarse por unidad y mejora la salud proyectada para la semana.",
                "Los costos se separan en CAPEX, OPEX, mantenimiento y quimicos.",
                "Los laboratorios de coagulacion y cloracion permiten cambiar dosis con efecto directo sobre turbidez, SST o E. coli.",
                "La simulacion no bloquea acciones por falta de dinero: el presupuesto funciona como metrica de eficiencia, no como restriccion dura.",
            ],
            styles["BulletBody"],
        )
    )

    story.append(paragraph("9. Cumplimiento y resultados finales", styles["SectionTitle"]))
    story.append(
        paragraph(
            "Al cierre de cada semana, el simulador compara el efluente con el modo normativo seleccionado. En la pantalla final se resume cuantas semanas cumplieron, cuanto impacto acumulado hubo, cual fue el costo total y que tan eficiente fue la operacion en terminos economicos.",
            styles["BodyWide"],
        )
    )
    story.append(scaled_image(IMG_FINAL, 17.3, 9.7))
    story.append(
        paragraph(
            "Resumen final del simulador: indicadores agregados, tabla por semana y exportacion CSV para analisis posterior.",
            styles["SmallNote"],
        )
    )

    story.append(paragraph("10. Secuencia recomendada para explicar el simulador en clase", styles["SectionTitle"]))
    story.extend(
        bullets(
            [
                "Mostrar primero la pantalla inicial y explicar presupuesto y severidad normativa.",
                "Presentar el escenario principal y el significado de cada boton del toolbar superior.",
                "Instalar una combinacion basica de pretratamiento, biologico y desinfeccion.",
                "Ejecutar una semana y revisar metricas inferiores, alertas y detalle de equipo.",
                "Comparar una planta incompleta con otra que incluya ecualizacion, sedimentacion primaria y desinfeccion.",
                "Cerrar con la pantalla final y el CSV para conectar el simulador con ejercicios de analisis posteriores.",
            ],
            styles["BulletBody"],
        )
    )
    story.append(
        paragraph(
            "Con este recorrido, PTAR EduLab funciona no solo como simulador interactivo, sino como apoyo para discutir operacion, decisiones de diseno, cumplimiento y efectos ambientales de una PTAR en un lenguaje accesible para estudiantes.",
            styles["BodyWide"],
        )
    )

    return story


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    doc = SimpleDocTemplate(
        str(OUTPUT_PATH),
        pagesize=A4,
        leftMargin=1.4 * cm,
        rightMargin=1.4 * cm,
        topMargin=1.5 * cm,
        bottomMargin=1.8 * cm,
        title="Guia de funcionamiento - PTAR EduLab",
        author="Codex",
        subject="Documento explicativo del simulador PTAR EduLab",
    )
    story = build_story()
    doc.build(story, onFirstPage=page_footer, onLaterPages=page_footer)
    print(OUTPUT_PATH)


if __name__ == "__main__":
    main()
