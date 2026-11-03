"""
Publicación de las sesiones de dictado en "Class for Teams" (la herramienta
"Class" de class.com integrada en Blackboard), para los cursos que ya no
tienen Blackboard Collaborate.

Cómo funciona (confirmado navegando de verdad con la sesión guardada; los
selectores de abajo salen del HTML real, no están inventados):

1. Entra a la página de contenido del curso
   (https://cibertec.blackboard.com/ultra/courses/<id>/outline). En los
   cursos con Teams aparece un botón "Class" / "Launch Class"
   (<button class="detail-item"> con <div class="call-to-action">Launch
   Class</div>). Un curso puede tener los dos (Collaborate y Class) o solo
   uno de ellos.
2. Al hacer clic en "Launch Class" Blackboard abre un panel lateral que
   carga la herramienta en un iframe de otro dominio
   (https://cibertec.class.com/react/lti/<uuid>...). Tarda varios segundos
   (~6s medidos) y pasa antes por iframes intermedios de autenticación
   (".../lti-launch/learn-auth-done"), así que no basta con esperar a que
   exista un iframe: se espera a que dentro del iframe "react/lti" aparezca
   el botón "Configuración y horario", que es lo último en pintarse.
3. La "clase enlazada" que el manual de Cibertec dice crear la primera vez
   (Clases enlazadas > Crear) ya viene creada automáticamente con el nombre
   del curso en todos los cursos revisados: la herramienta entra directo a
   la página de esa clase. Por eso aquí no se crea ninguna.
4. "Configuración y horario" abre el diálogo "Editar clase" (Material UI,
   role="dialog") con 3 pestañas: Información, Programar y Configuración
   de la clase. Solo se toca "Programar"; la configuración de acceso ya
   viene como pide el manual (los alumnos pueden unirse antes que el
   docente) y no se cambia.
5. En "Programar", "Agregar fechas de clase" (si aún no hay ningún bloque)
   o "Agregar Más Fechas" (data-analytics-id="add-sessions-button-add-more")
   agregan un bloque de horario con campos name="schedules.N.<campo>":
   startTime/endTime (input type="time", "HH:MM" 24h), dos dateRange
   (inicio y fin, "mm/dd/yyyy", input type="tel"), days (un select de MUI
   con opciones data-value 0=Domingo ... 6=Sábado) y label ("Etiqueta de
   sección"). Cada bloque genera una sesión por cada día marcado dentro
   del rango. Aquí se usa UN bloque por sesión (inicio = fin = la fecha de
   la sesión, y su día de semana), para respetar exactamente feriados y
   reprogramaciones del panel; la etiqueta es el título de la sesión.
   Debajo, "Fechas seleccionadas" lista lo que se va a crear
   (ej. "Lunes 11/09/2026 7:00 PM - 10:00 PM Sesión 1").
6. Ojo con dos cosas confirmadas:
   - Hacer clic en un campo de fecha abre un calendario emergente que tapa
     el campo de al lado; por eso se escribe con foco + teclado, sin clic.
   - Escape cierra el diálogo "Editar clase" COMPLETO (se pierde todo lo
     llenado); nunca se usa Escape: los menús se cierran con Tab.
7. "Guardar" guarda todo de una vez.
"""

import re
from datetime import date

from playwright.sync_api import sync_playwright

from willaq.autenticacion.login import URL_BLACKBOARD
from willaq.dictado.publicar import _cerrar_modal_anuncios_nuevos, _iniciar_sesion_blackboard

SELECTOR_BOTON_LAUNCH_CLASS = "button.detail-item"
TEXTO_BOTON_LAUNCH_CLASS = "Launch Class"
SELECTOR_BOTON_OPCIONES_COLLAB = '[analytics-id="course.outline.collab.overflowMenu.showMenu.button"]'
FRAGMENTO_URL_FRAME_CLASS = "class.com/react/lti"
SELECTOR_BOTON_AGREGAR_MAS_FECHAS = '[data-analytics-id="add-sessions-button-add-more"]'

MENSAJE_SIN_TEAMS = (
    "Este curso no tiene dónde crear clases: no aparece ni Blackboard Collaborate ni "
    'Class for Teams ("Launch Class") en su página de contenido.'
)


def _curso_tiene_launch_class(pagina, id_curso: str, timeout_ms: int = 30_000) -> bool:
    """Entra a la página de contenido del curso y espera el botón "Launch Class"."""
    pagina.goto(
        f"{URL_BLACKBOARD}ultra/courses/{id_curso}/outline",
        wait_until="domcontentloaded",
        timeout=60_000,
    )
    boton = pagina.locator(SELECTOR_BOTON_LAUNCH_CLASS, has_text=TEXTO_BOTON_LAUNCH_CLASS)
    try:
        boton.first.wait_for(state="visible", timeout=timeout_ms)
        return True
    except Exception:
        return False


def _abrir_class(pagina, notificar):
    """Hace clic en "Launch Class" y devuelve el iframe de Class ya cargado (o None)."""
    _cerrar_modal_anuncios_nuevos(pagina, notificar)
    pagina.locator(SELECTOR_BOTON_LAUNCH_CLASS, has_text=TEXTO_BOTON_LAUNCH_CLASS).first.click(timeout=15_000)

    frame_class = None
    for _ in range(240):  # hasta 60s, revisando cada 250ms
        frame_class = next((f for f in pagina.frames if FRAGMENTO_URL_FRAME_CLASS in f.url), None)
        if frame_class is not None:
            break
        pagina.wait_for_timeout(250)
    if frame_class is None:
        notificar("[ERROR] No cargó la herramienta Class (iframe de class.com).")
        return None

    try:
        frame_class.get_by_role("button", name="Configuración y horario").wait_for(state="visible", timeout=60_000)
    except Exception as error:
        notificar(f"[ERROR] Class no terminó de cargar (no apareció 'Configuración y horario'): {error}")
        return None
    return frame_class


def _fecha_mmddyyyy(fecha_iso: str) -> str:
    anio, mes, dia = fecha_iso.split("-")
    return f"{mes}/{dia}/{anio}"


def _hora_12h(hora_24: str) -> str:
    """'19:00' -> '7:00 PM', tal como lo muestra Class en "Fechas seleccionadas"."""
    horas, minutos = (int(x) for x in hora_24.split(":"))
    sufijo = "AM" if horas < 12 else "PM"
    return f"{(horas % 12) or 12}:{minutos:02d} {sufijo}"


def _clave_sesion(fecha_mmddyyyy: str, hora_inicio_12h: str) -> str:
    return f"{fecha_mmddyyyy} {hora_inicio_12h}"


def _claves_ya_programadas(texto_panel: str) -> set:
    """Lee "Fechas seleccionadas" y devuelve {"mm/dd/yyyy h:mm AM/PM"} ya existentes."""
    return {
        _clave_sesion(fecha, hora)
        for fecha, hora in re.findall(r"(\d{2}/\d{2}/\d{4})\s+(\d{1,2}:\d{2} [AP]M)\s*-", texto_panel)
    }


def _escribir_fecha(pagina, campo, valor: str):
    # Sin clic: el clic abre un calendario que tapa el campo de al lado.
    campo.focus()
    campo.press("Control+a")
    campo.press_sequentially(valor, delay=30)
    campo.press("Tab")
    pagina.wait_for_timeout(200)


def _llenar_bloque(pagina, frame_class, dialogo, indice: int, sesion: dict):
    prefijo = f"schedules.{indice}"
    fecha = _fecha_mmddyyyy(sesion["fecha"])

    dialogo.locator(f'input[name="{prefijo}.startTime"]').fill(sesion["hora_inicio"])
    dialogo.locator(f'input[name="{prefijo}.endTime"]').fill(sesion["hora_fin"])

    campos_fecha = dialogo.locator(f'input[name="{prefijo}.dateRange"]')
    _escribir_fecha(pagina, campos_fecha.nth(0), fecha)
    _escribir_fecha(pagina, campos_fecha.nth(1), fecha)

    # Días de la semana: select múltiple de MUI. Python: lunes=0; Class: domingo=0.
    dia_class = (date.fromisoformat(sesion["fecha"]).weekday() + 1) % 7
    dialogo.locator(f'[id="mui-component-select-{prefijo}.days"]').click()
    lista = frame_class.locator("[role=listbox]")
    lista.locator(f'[role=option][data-value="{dia_class}"]').click()
    pagina.wait_for_timeout(200)
    pagina.keyboard.press("Tab")  # cierra el menú; NO Escape (cierra el diálogo entero)
    lista.wait_for(state="detached", timeout=5_000)

    valor_dias = dialogo.locator(f'input[name="{prefijo}.days"]').input_value()
    if valor_dias != str(dia_class):
        raise RuntimeError(f"el día de la semana quedó '{valor_dias}' en vez de '{dia_class}'")

    dialogo.locator(f'input[name="{prefijo}.label"]').fill(sesion["titulo"])


def generar_sesiones_en_teams(id_curso: str, sesiones: list, notificar=None, guardar: bool = True) -> dict:
    """Programa las sesiones de dictado en Class for Teams del curso.

    'sesiones': lista de {"titulo", "fecha" (YYYY-MM-DD), "hora_inicio",
    "hora_fin" (HH:MM 24h)}. Omite las que ya estén programadas (misma fecha
    y hora de inicio). 'guardar=False' llena todo pero cancela al final
    (para probar sin crear nada).

    Devuelve {"estado": "ok"|"parcial"|"error", "publicados": N,
    "omitidos": N, "fallidos": [...], "error": "..."}.
    """
    notificar = notificar or print
    vacio = {"publicados": 0, "omitidos": 0, "fallidos": []}

    if not id_curso:
        return {"estado": "error", "error": "No se pudo identificar el curso en Blackboard.", **vacio}
    if not sesiones:
        return {"estado": "error", "error": "No hay sesiones para publicar.", **vacio}

    with sync_playwright() as playwright:
        contexto, pagina = _iniciar_sesion_blackboard(playwright, notificar)
        if pagina is None:
            return {"estado": "error", "error": "No hay una sesión activa. Inicia sesión primero.", **vacio}

        try:
            notificar("Abriendo Class for Teams del curso...")
            if not _curso_tiene_launch_class(pagina, id_curso):
                return {"estado": "error", "error": MENSAJE_SIN_TEAMS, **vacio}

            frame_class = _abrir_class(pagina, notificar)
            if frame_class is None:
                return {"estado": "error", "error": "No se pudo abrir Class for Teams del curso.", **vacio}

            frame_class.get_by_role("button", name="Configuración y horario").click()
            dialogo = frame_class.locator("[role=dialog]").first
            dialogo.wait_for(state="visible", timeout=20_000)
            dialogo.get_by_role("tab", name="Programar").click()
            panel = dialogo.locator("[role=tabpanel]:not([hidden])")
            panel.get_by_text("Horario de clase").wait_for(state="visible", timeout=15_000)
            pagina.wait_for_timeout(500)

            ya_programadas = _claves_ya_programadas(panel.inner_text())
            pendientes = []
            omitidos = 0
            for sesion in sesiones:
                clave = _clave_sesion(_fecha_mmddyyyy(sesion["fecha"]), _hora_12h(sesion["hora_inicio"]))
                if clave in ya_programadas:
                    omitidos += 1
                    notificar(f"[AVISO] Ya estaba programada, se omite: {sesion['titulo']}")
                else:
                    pendientes.append(sesion)

            if not pendientes:
                dialogo.get_by_role("button", name="Cancelar", exact=True).click()
                return {"estado": "ok", "publicados": 0, "omitidos": omitidos, "fallidos": []}

            campos_inicio = dialogo.locator('input[name^="schedules."][name$=".startTime"]')
            agregados = []
            fallidos = []
            for sesion in pendientes:
                notificar(f"Agregando sesión de Teams: {sesion['titulo']}...")
                antes = campos_inicio.count()
                try:
                    if antes == 0:
                        dialogo.get_by_role("button", name="Agregar fechas de clase").click()
                    else:
                        dialogo.locator(SELECTOR_BOTON_AGREGAR_MAS_FECHAS).click()
                    for _ in range(40):
                        if campos_inicio.count() > antes:
                            break
                        pagina.wait_for_timeout(250)
                    if campos_inicio.count() <= antes:
                        raise RuntimeError("no apareció el nuevo bloque de fechas")
                    indice = int(campos_inicio.nth(antes).get_attribute("name").split(".")[1])
                    _llenar_bloque(pagina, frame_class, dialogo, indice, sesion)
                    agregados.append(sesion)
                except Exception as error:
                    notificar(f"[ERROR] No se pudo agregar '{sesion['titulo']}': {error}")
                    fallidos.append(sesion["titulo"])
                    # Un bloque a medio llenar podría invalidar todo el guardado.
                    return {
                        "estado": "error",
                        "error": f"No se pudo llenar el horario de '{sesion['titulo']}'; no se guardó nada en Teams.",
                        "publicados": 0,
                        "omitidos": omitidos,
                        "fallidos": [s["titulo"] for s in pendientes],
                    }

            # Verificación antes de guardar: cada sesión agregada debe figurar en
            # "Fechas seleccionadas" con su fecha y hora.
            texto_final = panel.inner_text()
            claves_finales = _claves_ya_programadas(texto_final)
            for sesion in agregados:
                clave = _clave_sesion(_fecha_mmddyyyy(sesion["fecha"]), _hora_12h(sesion["hora_inicio"]))
                if clave not in claves_finales:
                    notificar(f"[ERROR] '{sesion['titulo']}' no aparece en 'Fechas seleccionadas' ({clave}).")
                    return {
                        "estado": "error",
                        "error": f"La sesión '{sesion['titulo']}' no quedó bien en el horario; no se guardó nada en Teams.",
                        "publicados": 0,
                        "omitidos": omitidos,
                        "fallidos": [s["titulo"] for s in pendientes],
                    }

            if not guardar:
                notificar(f"[PRUEBA] Se llenaron {len(agregados)} sesión(es); se cancela sin guardar.")
                dialogo.get_by_role("button", name="Cancelar", exact=True).click()
                return {"estado": "ok", "publicados": 0, "omitidos": omitidos, "fallidos": [], "prueba": len(agregados)}

            notificar("Guardando el horario en Class for Teams...")
            dialogo.get_by_role("button", name="Guardar", exact=True).click()
            try:
                dialogo.wait_for(state="detached", timeout=60_000)
            except Exception:
                detalle = ""
                alerta = dialogo.locator("[role=alert]")
                if alerta.count():
                    detalle = " ".join(alerta.all_inner_texts()).strip()
                return {
                    "estado": "error",
                    "error": f"Class for Teams no aceptó el guardado. {detalle}".strip(),
                    "publicados": 0,
                    "omitidos": omitidos,
                    "fallidos": [s["titulo"] for s in agregados],
                }

            for sesion in agregados:
                notificar(f"[OK] Programada: {sesion['titulo']}")
            return {"estado": "ok", "publicados": len(agregados), "omitidos": omitidos, "fallidos": []}
        finally:
            contexto.close()
