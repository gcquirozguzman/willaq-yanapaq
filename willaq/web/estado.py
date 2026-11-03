"""
Estado compartido del panel web, guardado en memoria.

El panel web es para un solo docente ejecutándose en su propia máquina (no
hay múltiples usuarios ni base de datos), así que basta con guardar el
progreso del login en un objeto en memoria. Se usa un candado
(threading.Lock) porque dos hilos lo tocan al mismo tiempo: el hilo de
Flask que atiende las peticiones del navegador, y el hilo en segundo plano
que corre Playwright.
"""

import threading


def mensaje_amigable(error):
    """Traduce errores técnicos (de Playwright, en inglés) a un texto que el
    docente entienda. El detalle técnico original sigue quedando en los logs.

    Se aplica al armar cada snapshot, así cubre todas las acciones del panel.
    """
    if not error or not isinstance(error, str):
        return error
    texto = error.lower()
    if "timeout" in texto and "exceeded" in texto:
        return (
            "Blackboard está tardando demasiado en responder (la página no cargó a tiempo). "
            "No es un problema de tu computadora ni del panel: espera unos minutos e inténtalo de nuevo."
        )
    if "target page, context or browser has been closed" in texto or "browser has been closed" in texto:
        return "El navegador que usa el panel se cerró antes de terminar. Inténtalo de nuevo."
    if "net::err_" in texto:
        return "No se pudo conectar con Blackboard. Revisa tu conexión a internet e inténtalo de nuevo."
    if "call log:" in texto or "locator." in texto or "page." in texto:
        return (
            "Blackboard no respondió como se esperaba y no se pudo completar la acción. "
            "Inténtalo de nuevo en unos minutos."
        )
    return error


def _resultado_amigable(resultado):
    if isinstance(resultado, dict) and resultado.get("error"):
        return {**resultado, "error": mensaje_amigable(resultado["error"])}
    return resultado


class EstadoLogin:
    """Guarda el progreso del login mientras corre en un hilo aparte."""

    def __init__(self):
        self._candado = threading.Lock()
        self.evento_cierre = threading.Event()
        self.nombre_docente = None
        self.tiene_avatar = False
        self._reiniciar_sin_candado()

    def _reiniciar_sin_candado(self):
        self.en_progreso = False
        self.logs = []
        # Fases posibles: inactivo, ejecutando, esperando_login_manual,
        # esperando_cierre, terminado.
        self.fase = "inactivo"
        self.resultado = None  # None | "ok" | "activa" | "aviso" | "error"
        self.error = None
        # Nota: 'nombre_docente' y 'tiene_avatar' NO se reinician aquí a
        # propósito, para que el header del panel no "parpadee" perdiendo
        # el nombre/foto mientras corre un nuevo intento de login.

    def iniciar(self):
        """Reinicia el estado para arrancar un nuevo intento de login."""
        with self._candado:
            self._reiniciar_sin_candado()
            self.en_progreso = True
            self.fase = "ejecutando"
        self.evento_cierre.clear()

    def limpiar_sesion(self):
        """Borra también la identidad mostrada (nombre/foto), a diferencia de
        'iniciar'. Se usa cuando de verdad se borró la sesión guardada en
        disco (ver willaq/autenticacion/login.py: borrar_sesion_guardada),
        para que el panel deje de mostrar un docente que ya cerró sesión.
        """
        with self._candado:
            self._reiniciar_sin_candado()
            self.nombre_docente = None
            self.tiene_avatar = False

    def agregar_log(self, mensaje: str):
        with self._candado:
            self.logs.append(mensaje)

    def marcar_fase(self, fase: str):
        with self._candado:
            self.fase = fase

    def marcar_terminado(
        self,
        resultado: str,
        error: str = None,
        nombre_docente: str = None,
        tiene_avatar: bool = False,
    ):
        with self._candado:
            self.en_progreso = False
            self.fase = "terminado"
            self.resultado = resultado
            self.error = error
            if nombre_docente:
                self.nombre_docente = nombre_docente
            if tiene_avatar:
                self.tiene_avatar = tiene_avatar

    def snapshot(self) -> dict:
        """Foto del estado actual, lista para convertir a JSON."""
        with self._candado:
            return {
                "en_progreso": self.en_progreso,
                "logs": list(self.logs),
                "fase": self.fase,
                "resultado": _resultado_amigable(self.resultado),
                "error": mensaje_amigable(self.error),
                "nombre_docente": self.nombre_docente,
                "tiene_avatar": self.tiene_avatar,
            }


class EstadoCursos:
    """Guarda el progreso de la búsqueda de cursos activos."""

    def __init__(self):
        self._candado = threading.Lock()
        self.obtenido_en = None
        self._reiniciar_sin_candado()

    def _reiniciar_sin_candado(self):
        self.en_progreso = False
        self.logs = []
        self.fase = "inactivo"  # inactivo | ejecutando | terminado
        self.resultado = None  # None | "ok" | "error"
        self.cursos = []
        self.error = None
        # Nota: 'obtenido_en' NO se reinicia aquí a propósito, para que la
        # fecha mostrada en el panel no desaparezca mientras corre una nueva
        # búsqueda (se actualiza recién cuando esa búsqueda termina bien).

    def iniciar(self):
        with self._candado:
            self._reiniciar_sin_candado()
            self.en_progreso = True
            self.fase = "ejecutando"

    def limpiar(self):
        """Como 'iniciar', pero también borra 'obtenido_en'.

        Se usa cuando de verdad se borró la lista de cursos guardada en
        disco (al borrar todos los accesos), para que el panel no siga
        mostrando la fecha de una lista que ya no existe.
        """
        with self._candado:
            self._reiniciar_sin_candado()
            self.obtenido_en = None

    def agregar_log(self, mensaje: str):
        with self._candado:
            self.logs.append(mensaje)

    def marcar_terminado(self, resultado: str, cursos: list = None, error: str = None, obtenido_en: str = None):
        with self._candado:
            self.en_progreso = False
            self.fase = "terminado"
            self.resultado = resultado
            self.cursos = cursos or []
            self.error = error
            if obtenido_en is not None:
                self.obtenido_en = obtenido_en

    def snapshot(self) -> dict:
        with self._candado:
            return {
                "en_progreso": self.en_progreso,
                "logs": list(self.logs),
                "fase": self.fase,
                "resultado": _resultado_amigable(self.resultado),
                "cursos": list(self.cursos),
                "error": mensaje_amigable(self.error),
                "obtenido_en": self.obtenido_en,
            }


class EstadoTarea:
    """Estado genérico para una tarea de fondo que abre el navegador.

    A diferencia de EstadoLogin/EstadoCursos (que llevan campos propios
    como 'nombre_docente' o 'cursos'), esta clase sirve para cualquier
    acción que simplemente corre en un hilo aparte y al final entrega un
    resultado en forma de diccionario (por ejemplo, {"publicados": N,
    "fallidos": [...]})); se usa para las acciones que publican o eliminan
    cosas reales en Blackboard (anuncios semanales, sesiones de dictado),
    que antes bloqueaban la petición HTTP mientras Playwright corría, sin
    poder mostrar ninguna señal de progreso en el panel mientras tanto.
    """

    def __init__(self):
        self._candado = threading.Lock()
        self._reiniciar_sin_candado()

    def _reiniciar_sin_candado(self):
        self.en_progreso = False
        self.logs = []
        self.fase = "inactivo"  # inactivo | ejecutando | terminado
        self.resultado = None
        self.error = None
        # 'total' es cuántos elementos hay que procesar (se sabe de
        # antemano cuando se publica una lista concreta de anuncios o
        # sesiones); queda en None cuando no se sabe (el barrido de
        # "eliminar sesiones no iniciadas" no tiene un total fijo, va
        # descubriendo qué eliminar sobre la marcha). 'procesados' cuenta
        # cuántos elementos ya se empezaron a procesar, sin importar si
        # terminaron bien o mal.
        self.total = None
        self.procesados = 0

    def iniciar(self, total: int = None):
        with self._candado:
            self._reiniciar_sin_candado()
            self.en_progreso = True
            self.fase = "ejecutando"
            self.total = total

    def agregar_log(self, mensaje: str):
        with self._candado:
            self.logs.append(mensaje)

    def incrementar_procesados(self):
        with self._candado:
            self.procesados += 1

    def marcar_terminado(self, resultado: dict = None, error: str = None):
        with self._candado:
            self.en_progreso = False
            self.fase = "terminado"
            self.resultado = resultado
            self.error = error

    def snapshot(self) -> dict:
        with self._candado:
            return {
                "en_progreso": self.en_progreso,
                "logs": list(self.logs),
                "fase": self.fase,
                "resultado": _resultado_amigable(self.resultado),
                "error": mensaje_amigable(self.error),
                "total": self.total,
                "procesados": self.procesados,
            }


class EstadoLoginGestionDocente:
    """Progreso del login en Gestión Docente, que corre en un hilo aparte.

    Es más simple que EstadoLogin: este portal no tiene nombre ni foto de
    perfil que mostrar, y su login no pide código SMS (solo usuario y
    contraseña, que el docente escribe en un modal del panel). Lo que sí
    tiene de más es 'sesion_activa', que aquí significa "las credenciales
    guardadas sirven para entrar": este portal no conserva sesión, así que
    lo que el panel comprueba al abrirse es eso (ver
    willaq/autenticacion/gestion_docente.py).
    """

    def __init__(self):
        self._candado = threading.Lock()
        self.evento_login_manual = threading.Event()
        self.evento_cierre = threading.Event()
        # None = todavía no se comprobó en esta ejecución del panel.
        self.sesion_activa = None
        self._reiniciar_sin_candado()

    def _reiniciar_sin_candado(self):
        self.en_progreso = False
        self.logs = []
        # Fases: inactivo, verificando, ejecutando, esperando_login_manual,
        # esperando_cierre, terminado.
        self.fase = "inactivo"
        self.resultado = None  # None | "ok" | "activa" | "aviso" | "error"
        self.error = None

    def iniciar(self, fase: str = "ejecutando"):
        with self._candado:
            self._reiniciar_sin_candado()
            self.en_progreso = True
            self.fase = fase
        self.evento_login_manual.clear()
        self.evento_cierre.clear()

    def agregar_log(self, mensaje: str):
        with self._candado:
            self.logs.append(mensaje)

    def marcar_fase(self, fase: str):
        with self._candado:
            self.fase = fase

    def marcar_terminado(self, resultado: str, error: str = None, sesion_activa: bool = None):
        with self._candado:
            self.en_progreso = False
            self.fase = "terminado"
            self.resultado = resultado
            self.error = error
            if sesion_activa is not None:
                self.sesion_activa = sesion_activa

    def snapshot(self) -> dict:
        with self._candado:
            return {
                "en_progreso": self.en_progreso,
                "logs": list(self.logs),
                "fase": self.fase,
                "resultado": _resultado_amigable(self.resultado),
                "error": mensaje_amigable(self.error),
                "sesion_activa": self.sesion_activa,
            }


# Una sola instancia compartida por todo el panel web
# (un solo docente, un solo proceso corriendo en su máquina).
estado_login = EstadoLogin()
estado_cursos = EstadoCursos()
estado_generar_anuncios = EstadoTarea()
estado_generar_sesiones = EstadoTarea()
estado_eliminar_sesiones = EstadoTarea()
estado_elementos_notas = EstadoTarea()
estado_notas = EstadoTarea()
# Cargar un recurso (el Excel de un formulario) también abre el navegador y
# puede tardar, así que corre como tarea de fondo igual que las demás.
estado_recurso_notas = EstadoTarea()
estado_login_gestion_docente = EstadoLoginGestionDocente()
# Misma clase, otra instancia: "Procesar Notas Gestión Docente" también abre
# una ventana y la mantiene hasta que el docente la cierra, así que necesita
# el mismo tipo de estado (fases + evento de cierre).
estado_procesar_notas_gd = EstadoLoginGestionDocente()
