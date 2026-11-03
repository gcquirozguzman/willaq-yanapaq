"""
Panel web local para docentes.

Este panel es una interfaz más amigable que la terminal para las mismas
funciones del CLI (por ahora: login y generación de la plantilla de
anuncios). Corre en la propia computadora del docente, en
http://127.0.0.1:5000, y no requiere Node.js ni ningún paso de "build":
es un servidor Flask simple sirviendo HTML, CSS y JavaScript planos.

Como Playwright necesita una ventana de navegador visible para que el
profesor complete el login y el SMS a mano, ese paso sigue abriéndose
aparte del panel; el panel solo reemplaza a la terminal para lanzar el
proceso, ver su progreso en vivo y confirmar los pasos manuales con
botones en vez de presionar ENTER.
"""

import threading
import webbrowser

from flask import Flask, jsonify, render_template, request, send_file

from willaq.anuncios.plantilla import generar_plantilla
from willaq.anuncios.publicar import generar_anuncios_en_blackboard
from willaq.anuncios.semanal import (
    guardar_configuracion_semanal,
    obtener_configuracion_semanal,
    reiniciar_configuraciones as reiniciar_anuncios_semanales,
)
from willaq.autenticacion import credenciales as credenciales_gestion_docente
from willaq.autenticacion import gestion_docente
from willaq.autenticacion.login import (
    RUTA_AVATAR_DOCENTE,
    borrar_sesion_guardada,
    cargar_estado_sesion_guardado,
    ejecutar_login,
)
from willaq.cursos.fechas import (
    guardar_fechas_curso,
    obtener_todas_las_fechas,
    reiniciar_configuraciones as reiniciar_fechas_cursos,
)
from willaq.cursos.listar import (
    cargar_cursos_guardados,
    cargar_grupos_elegidos,
    guardar_grupos_elegidos,
    obtener_cursos_activos,
    reiniciar_configuraciones as reiniciar_lista_cursos,
)
from willaq.dictado.feriados import guardar_feriados, obtener_feriados
from willaq.dictado.publicar import eliminar_sesiones_en_blackboard, generar_sesiones_en_blackboard
from willaq.dictado.teams import generar_sesiones_en_teams
from willaq.dictado.reprogramaciones import (
    guardar_reprogramacion,
    obtener_reprogramaciones_curso,
    reiniciar_configuraciones as reiniciar_reprogramaciones,
)
from willaq.dictado.sesiones import (
    guardar_configuracion_sesiones,
    obtener_configuracion_sesiones,
    obtener_todas_las_configuraciones as obtener_todas_las_sesiones,
    reiniciar_configuraciones as reiniciar_sesiones_dictado,
)
from willaq.notas.calculo import calcular_notas
from willaq.notas.consultar import obtener_elementos_calificables, obtener_notas_de_elemento
from willaq.notas import gestion_docente as gestion_docente_notas
from willaq.notas.gestion_docente import obtener_datos_del_curso
from willaq.notas.guardado import (
    guardar_calculo_gd,
    guardar_datos_gd,
    guardar_notas,
    guardar_recurso_nota,
    guardar_tipos_nota,
    obtener_calculos_gd,
    obtener_datos_gd,
    obtener_notas_de_curso,
    obtener_recursos_nota,
    obtener_tipos_nota,
    olvidar_recurso_nota,
    reiniciar_configuraciones as reiniciar_notas,
)
from willaq.notas.recursos import cargar_formulario
from willaq.web.estado import (
    estado_cursos,
    estado_eliminar_sesiones,
    estado_elementos_notas,
    estado_generar_anuncios,
    estado_generar_sesiones,
    estado_login,
    estado_login_gestion_docente,
    estado_notas,
    estado_procesar_notas_gd,
    estado_recurso_notas,
)


def _detectar_tipo_imagen(ruta) -> str:
    """Adivina el tipo MIME real de la foto de perfil mirando sus primeros bytes.

    Blackboard no siempre entrega el mismo formato de imagen, así que no
    podemos asumir un tipo fijo. Revisamos la "firma" del archivo en vez de
    confiar en el nombre del archivo.
    """
    with open(ruta, "rb") as archivo:
        cabecera = archivo.read(8)
    if cabecera.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if cabecera.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if cabecera.startswith(b"GIF87a") or cabecera.startswith(b"GIF89a"):
        return "image/gif"
    return "image/jpeg"


def crear_app() -> Flask:
    """Arma la aplicación Flask con todas sus rutas."""

    app = Flask(__name__)

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.post("/api/login/iniciar")
    def iniciar_login():
        if estado_login.en_progreso:
            return jsonify({"error": "Ya hay un login en curso."}), 409

        estado_login.iniciar()
        hilo = threading.Thread(target=_ejecutar_login_en_hilo, daemon=True)
        hilo.start()
        return jsonify({"ok": True})

    @app.post("/api/login/confirmar-cierre")
    def confirmar_cierre():
        estado_login.evento_cierre.set()
        return jsonify({"ok": True})

    @app.get("/api/login/estado")
    def consultar_estado_login():
        return jsonify(estado_login.snapshot())

    @app.post("/api/sesiones/borrar-todas")
    def borrar_todas_las_sesiones():
        """Deja el panel como recién instalado, para empezar de cero.

        Borra el perfil de navegador y la identidad en caché de Blackboard,
        olvida las credenciales de Gestión Docente, y reinicia todo lo que
        depende de la lista de cursos obtenida con esa sesión: la lista
        misma, las fechas de cada curso, los anuncios semanales, las
        sesiones de dictado, las reprogramaciones y las notas guardadas.
        Los feriados NO se tocan: no dependen de ninguna sesión ni de la
        lista de cursos, así que borrar accesos no debería hacer que el
        docente tenga que volver a cargarlos.
        """
        if (
            estado_login.en_progreso
            or estado_login_gestion_docente.en_progreso
            or estado_cursos.en_progreso
        ):
            return jsonify({"error": "Espera a que termine la operación en curso."}), 409

        error_blackboard = None
        try:
            borrar_sesion_guardada()
        except OSError as error:
            error_blackboard = str(error)

        credenciales_gestion_docente.olvidar()
        estado_login.limpiar_sesion()
        estado_login_gestion_docente.marcar_terminado("sin_credenciales", sesion_activa=False)

        reiniciar_lista_cursos()
        reiniciar_fechas_cursos()
        reiniciar_anuncios_semanales()
        reiniciar_sesiones_dictado()
        reiniciar_reprogramaciones()
        reiniciar_notas()
        estado_cursos.limpiar()
        estado_cursos.marcar_terminado("ok", cursos=[])

        if error_blackboard:
            return jsonify({"ok": False, "error": error_blackboard}), 500
        return jsonify({"ok": True})

    @app.get("/api/gestion-docente/credenciales")
    def consultar_credenciales_gestion_docente():
        """Dice si ya hay credenciales guardadas (nunca devuelve la contraseña)."""
        guardadas = credenciales_gestion_docente.cargar()
        return jsonify(
            {
                "hay_credenciales": guardadas is not None,
                "usuario": (guardadas or {}).get("usuario", ""),
            }
        )

    @app.post("/api/gestion-docente/login/iniciar")
    def iniciar_login_gestion_docente():
        if estado_login_gestion_docente.en_progreso:
            return jsonify({"error": "Ya hay una operación en curso en Gestión Docente."}), 409

        datos = request.get_json(silent=True) or {}
        usuario = (datos.get("usuario") or "").strip()
        clave = datos.get("clave") or ""
        if not usuario or not clave:
            return jsonify({"error": "Escribe tu usuario y tu contraseña."}), 400

        estado_login_gestion_docente.iniciar()
        hilo = threading.Thread(
            target=_login_gestion_docente_en_hilo, args=(usuario, clave), daemon=True
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.post("/api/gestion-docente/login/olvidar")
    def olvidar_credenciales_gestion_docente():
        credenciales_gestion_docente.olvidar()
        estado_login_gestion_docente.marcar_terminado("sin_credenciales", sesion_activa=False)
        return jsonify({"ok": True})

    @app.get("/api/gestion-docente/estado")
    def consultar_estado_gestion_docente():
        return jsonify(estado_login_gestion_docente.snapshot())

    @app.post("/api/gestion-docente/procesar-notas/tipos")
    def obtener_datos_gd_web():
        """Recorre el portal y trae los tipos de nota y la lista de alumnos.

        El recorrido incluye un paso manual (el token), así que corre en un
        hilo aparte y el panel lo sigue por su estado, como el resto de
        tareas que abren el navegador.
        """
        if estado_procesar_notas_gd.en_progreso:
            return jsonify({"error": "Ya hay una búsqueda en curso."}), 409

        curso = request.get_json(silent=True) or {}
        if not curso.get("codigo"):
            return jsonify({"error": "Elige un curso primero."}), 400

        estado_procesar_notas_gd.iniciar()
        hilo = threading.Thread(
            target=_obtener_datos_gd_en_hilo, args=(curso,), daemon=True
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/gestion-docente/procesar-notas/guardados/<codigo_curso>")
    def datos_gd_guardados(codigo_curso):
        guardado = obtener_datos_gd(codigo_curso) or {}
        return jsonify(
            {
                "tipos": guardado.get("tipos", []),
                "alumnos": guardado.get("alumnos", []),
                "obtenido_en": guardado.get("obtenido_en"),
                "calculos": obtener_calculos_gd(codigo_curso),
            }
        )

    @app.post("/api/gestion-docente/procesar-notas/calcular")
    def calcular_nota_gd():
        """Cruza los alumnos del portal con las notas de Blackboard y calcula.

        No escribe nada en ningún portal: devuelve el resultado para que el
        docente pueda revisarlo antes. La elección (qué notas entran y si se
        suman o promedian) se guarda para no rehacerla cada vez.
        """
        datos = request.get_json(silent=True) or {}
        codigo_curso = datos.get("codigo_curso")
        tipo_gd = datos.get("tipo_gd")
        elementos = datos.get("elementos") or []
        operacion = datos.get("operacion") or "promedio"

        if not codigo_curso or not elementos:
            return jsonify({"error": "Elige al menos una nota de Blackboard."}), 400

        guardado = obtener_datos_gd(codigo_curso) or {}
        alumnos = guardado.get("alumnos") or []
        if not alumnos:
            return jsonify(
                {"error": 'Todavía no hay alumnos del portal: pulsa "Obtener datos" primero.'}
            ), 400

        resultado = calcular_notas(
            alumnos, obtener_notas_de_curso(codigo_curso), elementos, operacion
        )
        guardar_calculo_gd(codigo_curso, tipo_gd, {"elementos": elementos, "operacion": operacion})
        return jsonify(resultado)

    @app.post("/api/gestion-docente/procesar-notas/escribir")
    def escribir_notas_gd():
        """Deja escritas en el portal las notas calculadas de un tipo.

        No guarda nada en Gestión Docente: escribe los valores en pantalla y
        deja la ventana abierta para que el docente los revise y decida.
        """
        if estado_procesar_notas_gd.en_progreso:
            return jsonify({"error": "Ya hay una operación en curso."}), 409

        datos = request.get_json(silent=True) or {}
        curso = datos.get("curso") or {}
        tipo_gd = datos.get("tipo_gd")
        elementos = datos.get("elementos") or []
        operacion = datos.get("operacion") or "promedio"

        if not curso.get("codigo") or not tipo_gd or not elementos:
            return jsonify({"error": "Falta el curso, el tipo de nota o las notas a usar."}), 400

        guardado = obtener_datos_gd(curso["codigo"]) or {}
        alumnos = guardado.get("alumnos") or []
        if not alumnos:
            return jsonify(
                {"error": 'Todavía no hay alumnos del portal: pulsa "Obtener datos" primero.'}
            ), 400

        # Se recalcula aquí en vez de recibir las notas del navegador: así lo
        # que se escribe en el portal sale de los mismos datos guardados que
        # se acaban de mostrar en pantalla, sin pasar por el camino largo.
        calculo = calcular_notas(
            alumnos, obtener_notas_de_curso(curso["codigo"]), elementos, operacion
        )
        notas = {
            fila["nombre_gd"]: fila["nota"]
            for fila in calculo["filas"]
            if fila.get("nota") is not None
        }
        if not notas:
            return jsonify({"error": "El cálculo no dejó ninguna nota que escribir."}), 400

        # Se escribe en la misma clase del portal de la que salieron los
        # alumnos: si el curso tiene varias, así no hay que volver a
        # averiguar cuál es.
        curso = {**curso, "clase_gd": guardado.get("clase")}

        estado_procesar_notas_gd.iniciar()
        hilo = threading.Thread(
            target=_escribir_notas_gd_en_hilo, args=(curso, tipo_gd, notas), daemon=True
        )
        hilo.start()
        return jsonify({"ok": True, "notas": len(notas)})

    @app.post("/api/gestion-docente/procesar-notas/cerrar")
    def cerrar_procesar_notas_gd():
        estado_procesar_notas_gd.evento_cierre.set()
        return jsonify({"ok": True})

    @app.get("/api/gestion-docente/procesar-notas/estado")
    def consultar_estado_procesar_notas_gd():
        return jsonify(estado_procesar_notas_gd.snapshot())

    @app.get("/api/avatar")
    def avatar_docente():
        if not RUTA_AVATAR_DOCENTE.exists():
            return jsonify({"error": "Todavía no hay una foto de perfil guardada."}), 404
        return send_file(RUTA_AVATAR_DOCENTE, mimetype=_detectar_tipo_imagen(RUTA_AVATAR_DOCENTE))

    @app.post("/api/plantilla/generar")
    def generar_plantilla_web():
        datos = request.get_json(silent=True) or {}
        resultado = generar_plantilla(forzar=bool(datos.get("forzar")))
        return jsonify(resultado)

    @app.post("/api/anuncios-semanales/guardar")
    def guardar_anuncios_semanales_web():
        datos = request.get_json(silent=True) or {}
        resultado = guardar_configuracion_semanal(datos)
        return jsonify(resultado)

    @app.get("/api/anuncios-semanales/<codigo_curso>")
    def consultar_anuncios_semanales_web(codigo_curso):
        return jsonify(obtener_configuracion_semanal(codigo_curso) or {})

    @app.post("/api/anuncios-semanales/generar-en-blackboard")
    def iniciar_generar_anuncios_en_blackboard():
        if estado_generar_anuncios.en_progreso:
            return jsonify({"error": "Ya se está generando en Blackboard."}), 409

        datos = request.get_json(silent=True) or {}
        anuncios = datos.get("anuncios") or []
        estado_generar_anuncios.iniciar(total=len(anuncios))
        hilo = threading.Thread(
            target=_generar_anuncios_en_blackboard_en_hilo,
            args=(datos.get("id_curso"), anuncios, bool(datos.get("eliminar_anuncios_existentes"))),
            daemon=True,
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/anuncios-semanales/generar-en-blackboard/estado")
    def consultar_estado_generar_anuncios():
        return jsonify(estado_generar_anuncios.snapshot())

    @app.post("/api/sesiones-dictado/guardar")
    def guardar_sesiones_dictado_web():
        datos = request.get_json(silent=True) or {}
        resultado = guardar_configuracion_sesiones(datos)
        return jsonify(resultado)

    @app.get("/api/sesiones-dictado/<codigo_curso>")
    def consultar_sesiones_dictado_web(codigo_curso):
        return jsonify(obtener_configuracion_sesiones(codigo_curso) or {})

    @app.get("/api/sesiones-dictado")
    def consultar_todas_las_sesiones_dictado_web():
        return jsonify(obtener_todas_las_sesiones())

    @app.get("/api/sesiones-dictado/<codigo_curso>/reprogramaciones")
    def consultar_reprogramaciones_web(codigo_curso):
        return jsonify(obtener_reprogramaciones_curso(codigo_curso))

    @app.post("/api/sesiones-dictado/generar-en-blackboard")
    def iniciar_generar_sesiones_en_blackboard():
        if estado_generar_sesiones.en_progreso:
            return jsonify({"error": "Ya se está generando en Blackboard."}), 409

        datos = request.get_json(silent=True) or {}
        sesiones = datos.get("sesiones") or []
        estado_generar_sesiones.iniciar(total=len(sesiones))
        hilo = threading.Thread(
            target=_generar_sesiones_en_blackboard_en_hilo,
            args=(datos.get("id_curso"), sesiones),
            daemon=True,
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/sesiones-dictado/generar-en-blackboard/estado")
    def consultar_estado_generar_sesiones():
        return jsonify(estado_generar_sesiones.snapshot())

    @app.post("/api/sesiones-dictado/eliminar-en-blackboard")
    def iniciar_eliminar_sesiones_en_blackboard():
        if estado_eliminar_sesiones.en_progreso:
            return jsonify({"error": "Ya se está eliminando en Blackboard."}), 409

        datos = request.get_json(silent=True) or {}
        estado_eliminar_sesiones.iniciar()
        hilo = threading.Thread(
            target=_eliminar_sesiones_en_blackboard_en_hilo,
            args=(datos.get("id_curso"),),
            daemon=True,
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/sesiones-dictado/eliminar-en-blackboard/estado")
    def consultar_estado_eliminar_sesiones():
        return jsonify(estado_eliminar_sesiones.snapshot())

    @app.post("/api/sesiones-dictado/reprogramar")
    def guardar_reprogramacion_web():
        datos = request.get_json(silent=True) or {}
        resultado = guardar_reprogramacion(datos)
        return jsonify(resultado)

    @app.get("/api/feriados")
    def consultar_feriados_web():
        return jsonify({"feriados": obtener_feriados()})

    @app.post("/api/feriados")
    def guardar_feriados_web():
        datos = request.get_json(silent=True) or {}
        resultado = guardar_feriados(datos.get("feriados") or {})
        return jsonify(resultado)

    @app.get("/api/cursos/fechas")
    def consultar_fechas_cursos_web():
        return jsonify(obtener_todas_las_fechas())

    @app.post("/api/cursos/fechas/guardar")
    def guardar_fechas_curso_web():
        datos = request.get_json(silent=True) or {}
        resultado = guardar_fechas_curso(datos)
        return jsonify(resultado)

    @app.post("/api/cursos/obtener")
    def iniciar_obtener_cursos():
        if estado_cursos.en_progreso:
            return jsonify({"error": "Ya se están buscando tus cursos."}), 409

        estado_cursos.iniciar()
        hilo = threading.Thread(target=_obtener_cursos_en_hilo, daemon=True)
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/cursos/estado")
    def consultar_estado_cursos():
        return jsonify(estado_cursos.snapshot())

    @app.get("/api/cursos/grupos")
    def consultar_grupos_elegidos():
        return jsonify({"grupos": cargar_grupos_elegidos()})

    @app.post("/api/cursos/grupos")
    def guardar_grupos_elegidos_web():
        datos = request.get_json(silent=True) or {}
        return jsonify(guardar_grupos_elegidos(datos.get("grupos")))

    @app.post("/api/notas/elementos")
    def iniciar_obtener_elementos_notas():
        if estado_elementos_notas.en_progreso:
            return jsonify({"error": "Ya se están buscando los exámenes del curso."}), 409

        datos = request.get_json(silent=True) or {}
        estado_elementos_notas.iniciar()
        hilo = threading.Thread(
            target=_obtener_elementos_notas_en_hilo,
            args=(datos.get("id_curso"), datos.get("codigo_curso")),
            daemon=True,
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/notas/elementos/estado")
    def consultar_estado_elementos_notas():
        return jsonify(estado_elementos_notas.snapshot())

    @app.post("/api/notas/obtener")
    def iniciar_obtener_notas():
        if estado_notas.en_progreso:
            return jsonify({"error": "Ya se están obteniendo notas."}), 409

        datos = request.get_json(silent=True) or {}
        estado_notas.iniciar()
        hilo = threading.Thread(
            target=_obtener_notas_en_hilo,
            args=(datos.get("id_curso"), datos.get("elemento"), datos.get("codigo_curso")),
            daemon=True,
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/notas/obtener/estado")
    def consultar_estado_notas():
        return jsonify(estado_notas.snapshot())

    @app.get("/api/notas/guardadas/<codigo_curso>")
    def consultar_notas_guardadas(codigo_curso):
        """Todo lo que ya se descargó de un curso, sin tocar Blackboard.

        Es lo que hace que abrir "Obtener notas" sea instantáneo: los tipos
        de nota y las notas de cada uno se leen de disco, y solo se vuelve a
        consultar Blackboard cuando el docente lo pide con un botón.
        """
        guardado = obtener_tipos_nota(codigo_curso) or {}
        return jsonify(
            {
                "elementos": guardado.get("elementos") or [],
                "obtenido_en": guardado.get("obtenido_en"),
                "notas": obtener_notas_de_curso(codigo_curso),
                # Los recursos (formularios) van en la misma lista que los
                # elementos de Blackboard: para el docente son otra nota más.
                "recursos": obtener_recursos_nota(codigo_curso),
            }
        )

    @app.post("/api/notas/recursos/cargar")
    def cargar_recurso_nota():
        """Lee las notas de un recurso (por ahora, el Excel de un formulario).

        Abre el navegador con la sesión de Blackboard, porque ese Excel vive
        en la nube de la institución y solo se deja abrir estando dentro.
        """
        if estado_recurso_notas.en_progreso:
            return jsonify({"error": "Ya se está cargando un recurso."}), 409

        datos = request.get_json(silent=True) or {}
        codigo_curso = datos.get("codigo_curso")
        nombre = (datos.get("nombre") or "").strip()
        url = (datos.get("url") or "").strip()
        columna = (datos.get("columna") or "").strip()

        if not codigo_curso or not nombre or not url:
            return jsonify({"error": "Falta el curso, el nombre o la URL."}), 400
        if not columna:
            return jsonify({"error": "Indica en qué columna están las notas."}), 400

        estado_recurso_notas.iniciar()
        hilo = threading.Thread(
            target=_cargar_recurso_en_hilo,
            args=(codigo_curso, nombre, datos.get("tipo") or "formulario", url, columna),
            daemon=True,
        )
        hilo.start()
        return jsonify({"ok": True})

    @app.get("/api/notas/recursos/estado")
    def consultar_estado_recurso_nota():
        return jsonify(estado_recurso_notas.snapshot())

    @app.post("/api/notas/recursos/eliminar")
    def eliminar_recurso_nota():
        datos = request.get_json(silent=True) or {}
        if not datos.get("codigo_curso") or not datos.get("nombre"):
            return jsonify({"error": "Falta el curso o el nombre del recurso."}), 400
        olvidar_recurso_nota(datos["codigo_curso"], datos["nombre"])
        return jsonify({"ok": True})

    return app


def _ejecutar_login_en_hilo():
    """Corre el flujo de login en un hilo aparte, reportando todo al estado compartido.

    Le pasamos a 'ejecutar_login' nuestras propias versiones de notificar/esperar,
    basadas en el estado en memoria y en eventos, en vez de print()/input().
    """

    def notificar(mensaje):
        estado_login.agregar_log(mensaje)

    def marcar_esperando_login_manual():
        estado_login.marcar_fase("esperando_login_manual")

    def esperar_orden_de_cierre():
        estado_login.marcar_fase("esperando_cierre")
        estado_login.evento_cierre.wait()
        estado_login.evento_cierre.clear()

    def al_confirmar_sesion(resultado, datos_docente):
        # Se reporta apenas se confirma la sesión, sin esperar a que el
        # navegador termine de cerrarse: cerrar un launch_persistent_context
        # a veces tarda mucho o se cuelga, y si el panel esperara a que
        # ejecutar_login() retorne para enterarse, se quedaría mostrando
        # "en proceso" para siempre aunque el login sí haya funcionado.
        estado_login.marcar_terminado(
            resultado,
            nombre_docente=datos_docente.get("nombre"),
            tiene_avatar=bool(datos_docente.get("ruta_avatar")),
        )

    try:
        resultado, datos_docente = ejecutar_login(
            notificar=notificar,
            marcar_esperando_login_manual=marcar_esperando_login_manual,
            esperar_orden_de_cierre=esperar_orden_de_cierre,
            al_confirmar_sesion=al_confirmar_sesion,
        )
        # "ok"/"activa" ya se reportaron en 'al_confirmar_sesion'; esto solo
        # cubre "aviso", cuyo resultado final recién se sabe aquí (después
        # de que el profesor confirma que puede cerrar el navegador).
        if resultado == "aviso":
            estado_login.marcar_terminado(
                resultado,
                nombre_docente=datos_docente.get("nombre"),
                tiene_avatar=bool(datos_docente.get("ruta_avatar")),
            )
    except Exception as error:
        # Capturamos cualquier falla inesperada para mostrarla en el panel
        # en vez de que el hilo muera en silencio y el navegador se quede
        # esperando para siempre.
        estado_login.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_login.marcar_terminado("error", error=str(error))


def _login_gestion_docente_en_hilo(usuario: str, clave: str):
    """Prueba el usuario y la contraseña de Gestión Docente y los guarda si sirven.

    Corre en un hilo aparte porque abre un navegador y entra de verdad al
    portal: es la única forma de saber si las credenciales valen, y tarda
    unos segundos.
    """

    def notificar(mensaje):
        estado_login_gestion_docente.agregar_log(mensaje)

    try:
        resultado = gestion_docente.guardar_y_probar_credenciales(
            usuario, clave, notificar=notificar
        )
        estado = resultado.get("estado")
        estado_login_gestion_docente.marcar_terminado(
            estado, error=resultado.get("error"), sesion_activa=estado == "activa"
        )
    except Exception as error:
        estado_login_gestion_docente.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_login_gestion_docente.marcar_terminado("error", error=str(error), sesion_activa=False)


def _obtener_datos_gd_en_hilo(curso: dict):
    """Trae de Gestión Docente los tipos de nota y los alumnos, en un hilo aparte.

    El recorrido se detiene a la mitad esperando a que el docente escriba el
    token en la ventana del navegador, así que puede durar varios minutos:
    por eso corre aparte y no bloqueando la petición HTTP.
    """

    def notificar(mensaje):
        estado_procesar_notas_gd.agregar_log(mensaje)

    def marcar_esperando_token():
        estado_procesar_notas_gd.marcar_fase("esperando_login_manual")

    def cancelado():
        return estado_procesar_notas_gd.evento_cierre.is_set()

    try:
        resultado = obtener_datos_del_curso(
            curso,
            notificar=notificar,
            cancelado=cancelado,
            marcar_esperando_token=marcar_esperando_token,
        )
        estado = resultado.get("estado")
        if estado == "ok":
            guardar_datos_gd(
                curso.get("codigo"),
                resultado.get("tipos") or [],
                resultado.get("alumnos") or [],
                clase=resultado.get("clase"),
            )
        # Si el portal rechazó las credenciales guardadas, la fila de sesión
        # del panel tiene que enterarse: ya no hay con qué entrar.
        if estado in ("sin_credenciales", "credenciales"):
            estado_login_gestion_docente.marcar_terminado(estado, sesion_activa=False)
        estado_procesar_notas_gd.marcar_terminado(
            estado,
            error=resultado.get("error"),
            sesion_activa=estado not in ("sin_credenciales", "credenciales"),
        )
    except Exception as error:
        estado_procesar_notas_gd.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_procesar_notas_gd.marcar_terminado("error", error=str(error))
    finally:
        estado_procesar_notas_gd.evento_cierre.clear()


def _cargar_recurso_en_hilo(codigo_curso: str, nombre: str, tipo: str, url: str, columna: str):
    """Lee el recurso y deja sus notas guardadas como las de Blackboard.

    Corre aparte porque abre el navegador con la sesión del docente, y eso
    puede tardar (y a veces pedirle algo en pantalla).
    """

    def notificar(mensaje):
        estado_recurso_notas.agregar_log(mensaje)

    try:
        resultado = cargar_formulario(url, columna, notificar=notificar)
        if resultado.get("estado") != "ok":
            estado_recurso_notas.marcar_terminado(error=resultado.get("error"))
            return

        alumnos = resultado.get("alumnos") or []
        # Se guardan igual que las de Blackboard, en el mismo archivo: de ahí
        # en adelante esta nota se usa como cualquier otra (verla, y armar
        # con ella una nota de Gestión Docente).
        guardar_notas(codigo_curso, nombre, {"alumnos": alumnos, "sobre": None})
        guardar_recurso_nota(
            codigo_curso,
            {"nombre": nombre, "tipo": tipo, "url": url, "columna": columna.upper()},
        )
        notificar(f"[OK] {len(alumnos)} alumno(s) leídos del formulario.")
        estado_recurso_notas.marcar_terminado(
            {"nombre": nombre, "alumnos": len(alumnos), "columna_nombres": resultado.get("columna_nombres")}
        )
    except Exception as error:
        estado_recurso_notas.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_recurso_notas.marcar_terminado(error=str(error))


def _escribir_notas_gd_en_hilo(curso: dict, tipo_gd: str, notas: dict):
    """Escribe las notas calculadas en la pantalla del portal, en un hilo aparte.

    Como el recorrido pasa por el token y después deja la ventana abierta
    hasta que el docente la cierre, esto puede durar bastante: por eso corre
    aparte y no bloqueando la petición HTTP.
    """

    def notificar(mensaje):
        estado_procesar_notas_gd.agregar_log(mensaje)

    def marcar_esperando_token():
        estado_procesar_notas_gd.marcar_fase("esperando_login_manual")

    # La tarea se da por terminada apenas las notas quedan escritas. Lo que
    # viene después (revisarlas y guardar) lo hace el docente en la ventana,
    # así que no tiene sentido que el panel siga mostrándose ocupado.
    ya_termino = threading.Event()

    def al_quedar_listo(resultado):
        estado_procesar_notas_gd.marcar_terminado("ok")
        ya_termino.set()

    def cancelado():
        return estado_procesar_notas_gd.evento_cierre.is_set()

    try:
        resultado = gestion_docente_notas.escribir_notas_en_portal(
            curso,
            tipo_gd,
            notas,
            notificar=notificar,
            cancelado=cancelado,
            marcar_esperando_token=marcar_esperando_token,
            al_quedar_listo=al_quedar_listo,
        )
        estado = resultado.get("estado")
        if estado in ("sin_credenciales", "credenciales"):
            estado_login_gestion_docente.marcar_terminado(estado, sesion_activa=False)
        # Si ya se dio por terminada al escribir, no se vuelve a tocar: el
        # docente pudo haber empezado otra cosa mientras revisaba.
        if not ya_termino.is_set():
            estado_procesar_notas_gd.marcar_terminado(estado, error=resultado.get("error"))
    except Exception as error:
        estado_procesar_notas_gd.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        if not ya_termino.is_set():
            estado_procesar_notas_gd.marcar_terminado("error", error=str(error))
    finally:
        if not ya_termino.is_set():
            estado_procesar_notas_gd.evento_cierre.clear()


def _obtener_cursos_en_hilo():
    """Corre la búsqueda de cursos en un hilo aparte, igual que el login."""

    def notificar(mensaje):
        estado_cursos.agregar_log(mensaje)

    info_actualizacion = {}
    try:
        cursos = obtener_cursos_activos(notificar=notificar, info_actualizacion=info_actualizacion)
        if info_actualizacion.get("actualizado"):
            # La lista de cursos es la base de todo el flujo (fechas de cada
            # curso, Anuncios Semanales, Sesiones Dictado, y los tipos de
            # nota y las notas guardadas de "Obtener notas"): al renovarla de
            # verdad (no cuando se mantuvo la lista guardada por un fallo),
            # se empieza de cero también en todas ellas, como se advierte en
            # el modal de confirmación antes de obtener los cursos.
            reiniciar_fechas_cursos()
            reiniciar_anuncios_semanales()
            reiniciar_sesiones_dictado()
            reiniciar_reprogramaciones()
            reiniciar_notas()
            notificar(
                "Se reinició la configuración de fechas de curso, Anuncios Semanales, "
                "Sesiones Dictado y las notas guardadas."
            )
        guardado = cargar_cursos_guardados()
        obtenido_en = guardado.get("obtenido_en") if guardado else None
        estado_cursos.marcar_terminado("ok", cursos=cursos, obtenido_en=obtenido_en)
    except Exception as error:
        estado_cursos.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_cursos.marcar_terminado("error", error=str(error))


def _generar_anuncios_en_blackboard_en_hilo(id_curso, anuncios, eliminar_existentes=False):
    """Corre la publicación de anuncios en un hilo aparte, igual que el login."""

    def notificar(mensaje):
        estado_generar_anuncios.agregar_log(mensaje)
        # "Creando anuncio: ..." se emite una sola vez por cada anuncio, justo
        # antes de intentarlo (ver willaq/anuncios/publicar.py): contar esas
        # líneas es lo que le permite al panel mostrar "N de M" en la rueda
        # de carga en vez de una animación sin ninguna señal de avance.
        if mensaje.startswith("Creando anuncio:"):
            estado_generar_anuncios.incrementar_procesados()

    try:
        resultado = generar_anuncios_en_blackboard(
            id_curso, anuncios, eliminar_existentes=eliminar_existentes, notificar=notificar
        )
        estado_generar_anuncios.marcar_terminado(resultado=resultado)
    except Exception as error:
        estado_generar_anuncios.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_generar_anuncios.marcar_terminado(error=str(error))


def _generar_sesiones_en_blackboard_en_hilo(id_curso, sesiones):
    """Corre la creación de sesiones en un hilo aparte.

    Primero intenta con Blackboard Collaborate; si el curso no lo tiene
    (algunos cursos ya solo tienen Class for Teams), las crea en Teams (ver
    willaq/dictado/teams.py). El docente no tiene que elegir nada.
    """

    def notificar(mensaje):
        estado_generar_sesiones.agregar_log(mensaje)
        if mensaje.startswith(("Creando sesión de Collaborate:", "Agregando sesión de Teams:")):
            estado_generar_sesiones.incrementar_procesados()

    try:
        resultado = generar_sesiones_en_blackboard(id_curso, sesiones, notificar=notificar)
        resultado["destino"] = "Blackboard Collaborate"
        if resultado.get("sin_collaborate"):
            notificar("Este curso no tiene Blackboard Collaborate; se crearán en Class for Teams.")
            resultado = generar_sesiones_en_teams(id_curso, sesiones, notificar=notificar)
            resultado["destino"] = "Class for Teams"
        estado_generar_sesiones.marcar_terminado(resultado=resultado)
    except Exception as error:
        estado_generar_sesiones.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_generar_sesiones.marcar_terminado(error=str(error))


def _eliminar_sesiones_en_blackboard_en_hilo(id_curso):
    """Corre el barrido de eliminación de sesiones de Collaborate en un hilo aparte."""

    def notificar(mensaje):
        estado_eliminar_sesiones.agregar_log(mensaje)
        # No hay un total conocido de antemano (es un barrido: se va
        # descubriendo qué eliminar), así que aquí 'procesados' solo sirve
        # para mostrar un contador ("N eliminadas hasta el momento"), no un
        # porcentaje.
        if mensaje.startswith("Eliminando sesión de Collaborate:"):
            estado_eliminar_sesiones.incrementar_procesados()

    try:
        resultado = eliminar_sesiones_en_blackboard(id_curso, notificar=notificar)
        estado_eliminar_sesiones.marcar_terminado(resultado=resultado)
    except Exception as error:
        estado_eliminar_sesiones.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_eliminar_sesiones.marcar_terminado(error=str(error))


def _obtener_elementos_notas_en_hilo(id_curso, codigo_curso):
    """Busca en un hilo aparte los exámenes/actividades calificables del curso."""

    def notificar(mensaje):
        estado_elementos_notas.agregar_log(mensaje)

    try:
        resultado = obtener_elementos_calificables(id_curso, notificar=notificar)
        if resultado.get("estado") == "ok":
            # Se guardan para que la próxima vez que se abra el panel la
            # lista salga al instante, sin volver a abrir el navegador.
            guardar_tipos_nota(codigo_curso, resultado.get("elementos"))
        estado_elementos_notas.marcar_terminado(resultado=resultado)
    except Exception as error:
        estado_elementos_notas.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_elementos_notas.marcar_terminado(error=str(error))


def _obtener_notas_en_hilo(id_curso, nombre_elemento, codigo_curso):
    """Lee en un hilo aparte las notas de todos los alumnos de un elemento."""

    def notificar(mensaje):
        estado_notas.agregar_log(mensaje)
        # "Leyendo página N..." se emite una vez por cada página de la lista
        # de alumnos (ver willaq/notas/consultar.py). No se sabe de antemano
        # cuántas páginas hay, así que esto solo alimenta un contador ("N
        # hasta el momento"), no un porcentaje.
        if mensaje.startswith("Leyendo página"):
            estado_notas.incrementar_procesados()

    try:
        resultado = obtener_notas_de_elemento(id_curso, nombre_elemento, notificar=notificar)
        if resultado.get("estado") == "ok":
            guardar_notas(codigo_curso, nombre_elemento, resultado)
        estado_notas.marcar_terminado(resultado=resultado)
    except Exception as error:
        estado_notas.agregar_log(f"[ERROR] Ocurrió un problema inesperado: {error}")
        estado_notas.marcar_terminado(error=str(error))


def _restaurar_sesion_guardada():
    """Si ya se había hecho login antes, precarga esa identidad en el estado.

    Así el panel muestra tu nombre/foto y desbloquea las herramientas de
    inmediato al arrancar, sin obligarte a hacer clic en "Iniciar sesión"
    otra vez solo porque reiniciaste el panel. La sesión real (cookies)
    vive en el perfil de navegador y no se toca aquí; si en verdad expiró,
    el próximo intento real de usar Blackboard lo detectará igual.
    """
    guardado = cargar_estado_sesion_guardado()
    if guardado:
        estado_login.marcar_terminado(
            "activa",
            nombre_docente=guardado.get("nombre"),
            tiene_avatar=guardado.get("tiene_avatar", False),
        )


def _restaurar_cursos_guardados():
    """Si ya se había obtenido la lista de cursos antes, precárgala en el estado.

    Igual que con la sesión: la búsqueda real solo ocurre cuando el docente
    presiona "Obtener" otra vez, pero así no se pierde la última lista
    encontrada solo por haber reiniciado el panel.
    """
    guardado = cargar_cursos_guardados()
    if guardado is not None:
        estado_cursos.marcar_terminado("ok", cursos=guardado.get("cursos") or [], obtenido_en=guardado.get("obtenido_en"))


def iniciar_panel(host: str = "127.0.0.1", puerto: int = 5000):
    """Levanta el panel web y abre el navegador automáticamente."""

    app = crear_app()
    _restaurar_sesion_guardada()
    _restaurar_cursos_guardados()
    url = f"http://{host}:{puerto}"

    print("=" * 70)
    print("WILLAQ YANAPAQ - Panel web del docente")
    print("=" * 70)
    print(f"Abriendo el panel en: {url}")
    print("Para detenerlo, vuelve a esta terminal y presiona Ctrl+C.")
    print()

    threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    app.run(host=host, port=puerto, debug=False, threaded=True)
