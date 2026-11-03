// Panel web de Willaq Yanapaq: solo usa fetch + sondeo (polling) periódico,
// sin frameworks ni paso de "build".

// --- Tema claro/oscuro ---

const CLAVE_TEMA = "willaq-tema";
const botonTema = document.getElementById("boton-tema");

function aplicarTema(tema) {
  document.documentElement.setAttribute("data-tema", tema);
  botonTema.textContent = tema === "oscuro" ? "Modo claro" : "Modo oscuro";
}

function alternarTema() {
  const actual = document.documentElement.getAttribute("data-tema");
  const nuevo = actual === "oscuro" ? "claro" : "oscuro";
  localStorage.setItem(CLAVE_TEMA, nuevo);
  aplicarTema(nuevo);
}

(function iniciarTema() {
  const guardado = localStorage.getItem(CLAVE_TEMA);
  if (guardado) {
    aplicarTema(guardado);
  } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    aplicarTema("oscuro");
  } else {
    aplicarTema("claro");
  }
})();

botonTema.addEventListener("click", alternarTema);

// --- Selector de fecha propio (calendario chico, sin librerías) ---
// El <input type="date"> nativo muestra mm/dd/aaaa o dd/mm/aaaa según el
// idioma configurado en el NAVEGADOR (no según esta app), y ocultar su
// texto con CSS rompía el resaltado del segmento con foco y el doble
// clic (ya se probó). La solución: dejar de usar ese input para mostrar
// algo. Cada campo de fecha es ahora un <input type="hidden"> (guarda el
// valor real en ISO "YYYY-MM-DD", igual que antes, así que el resto del
// código no cambia) más un <button> visible que el docente ve y clickea,
// siempre en día/mes/año, que abre un calendario propio.
//
// El calendario se muestra con el atributo "popover": eso lo dibuja en la
// misma "capa superior" del navegador que el <dialog> que lo contiene
// (confirmado: un position:absolute/fixed común quedaba tapado por el
// propio <dialog>, sin importar el z-index; "popover" es el mecanismo que
// el navegador ofrece justo para esto), sin tener que tocar el overflow
// de ningún diálogo.
function formatearFechaCorta(valorIso) {
  if (!valorIso) {
    return "";
  }
  const [anio, mes, dia] = valorIso.split("-");
  if (!anio || !mes || !dia) {
    return "";
  }
  return `${dia}/${mes}/${anio}`;
}

const MESES_CALENDARIO = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const DIAS_CALENDARIO = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function _fechaALocalISO(fecha) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

let _contadorCalendarios = 0;

// Activa el selector sobre un par campoOculto (input type="hidden", guarda
// el valor real) + boton (lo que se ve y se clickea). Devuelve
// { establecer(iso) } para poder ponerle una fecha por código (al cargar
// una configuración guardada, sin que el docente la escriba).
function activarSelectorDeFecha(campoOculto, boton) {
  _contadorCalendarios += 1;
  const popover = document.createElement("div");
  popover.className = "calendario-popover";
  popover.id = `calendario-popover-${_contadorCalendarios}`;
  popover.setAttribute("popover", "auto");
  boton.insertAdjacentElement("afterend", popover);

  let mesMostrado = new Date();

  function actualizarBoton() {
    const texto = formatearFechaCorta(campoOculto.value);
    boton.textContent = texto || "dd/mm/aaaa";
    boton.classList.toggle("vacio", !texto);
  }

  function dibujar() {
    const anio = mesMostrado.getFullYear();
    const mes = mesMostrado.getMonth();
    const hoyIso = _fechaALocalISO(new Date());

    popover.innerHTML = "";

    const cabecera = document.createElement("div");
    cabecera.className = "calendario-cabecera";
    const botonAnterior = document.createElement("button");
    botonAnterior.type = "button";
    botonAnterior.textContent = "‹";
    botonAnterior.setAttribute("aria-label", "Mes anterior");
    botonAnterior.addEventListener("click", () => {
      mesMostrado = new Date(anio, mes - 1, 1);
      dibujar();
    });
    const titulo = document.createElement("span");
    titulo.textContent = `${MESES_CALENDARIO[mes]} ${anio}`;
    const botonSiguiente = document.createElement("button");
    botonSiguiente.type = "button";
    botonSiguiente.textContent = "›";
    botonSiguiente.setAttribute("aria-label", "Mes siguiente");
    botonSiguiente.addEventListener("click", () => {
      mesMostrado = new Date(anio, mes + 1, 1);
      dibujar();
    });
    cabecera.append(botonAnterior, titulo, botonSiguiente);
    popover.appendChild(cabecera);

    const grilla = document.createElement("div");
    grilla.className = "calendario-grilla";
    for (const nombreDia of DIAS_CALENDARIO) {
      const celda = document.createElement("span");
      celda.className = "calendario-diasemana";
      celda.textContent = nombreDia;
      grilla.appendChild(celda);
    }

    // La semana empieza en lunes: getDay() da 0=domingo..6=sábado.
    const primerDiaMes = new Date(anio, mes, 1);
    const desplazo = (primerDiaMes.getDay() + 6) % 7;

    for (let i = 0; i < 42; i++) {
      const fecha = new Date(anio, mes, 1 - desplazo + i);
      const iso = _fechaALocalISO(fecha);
      const botonDia = document.createElement("button");
      botonDia.type = "button";
      botonDia.className = "calendario-dia";
      botonDia.textContent = String(fecha.getDate());
      if (fecha.getMonth() !== mes) botonDia.classList.add("fuera-de-mes");
      if (iso === hoyIso) botonDia.classList.add("hoy");
      if (iso === campoOculto.value) botonDia.classList.add("elegido");
      botonDia.addEventListener("click", () => {
        campoOculto.value = iso;
        campoOculto.dispatchEvent(new Event("change", { bubbles: true }));
        actualizarBoton();
        popover.hidePopover();
      });
      grilla.appendChild(botonDia);
    }
    popover.appendChild(grilla);
  }

  boton.addEventListener("click", () => {
    mesMostrado = campoOculto.value ? new Date(`${campoOculto.value}T00:00:00`) : new Date();
    dibujar();
    const posicion = boton.getBoundingClientRect();
    popover.style.top = `${posicion.bottom + 4}px`;
    popover.style.left = `${posicion.left}px`;
    popover.showPopover();
  });

  actualizarBoton();

  return {
    establecer(valorIso) {
      campoOculto.value = valorIso || "";
      actualizarBoton();
    },
  };
}

function crearSelectorDeFecha(idCampoOculto, idBoton) {
  const campoOculto = document.getElementById(idCampoOculto);
  const boton = document.getElementById(idBoton);
  return activarSelectorDeFecha(campoOculto, boton);
}

const instanciasFecha = {};
[
  ["campo-fecha-inicio-curso", "campo-fecha-inicio-curso-boton"],
  ["campo-fecha-fin-curso", "campo-fecha-fin-curso-boton"],
  ["campo-fecha-regularizacion", "campo-fecha-regularizacion-boton"],
  ["campo-fecha-reprogramada", "campo-fecha-reprogramada-boton"],
  ["campo-nuevo-feriado", "campo-nuevo-feriado-boton"],
].forEach(([idCampo, idBoton]) => {
  instanciasFecha[idCampo] = crearSelectorDeFecha(idCampo, idBoton);
});

function establecerFecha(idCampo, valorIso) {
  const instancia = instanciasFecha[idCampo];
  if (instancia) {
    instancia.establecer(valorIso);
  }
}

// --- Login ---

const botonIniciarLogin = document.getElementById("boton-iniciar-login");
const botonConfirmarCierre = document.getElementById("boton-confirmar-cierre");
const registroLogin = document.getElementById("registro-login");
const puntoEstado = document.getElementById("punto-estado");
const tituloEstado = document.getElementById("titulo-estado");
const descripcionEstado = document.getElementById("descripcion-estado");
const etiquetaEstadoLogin = document.getElementById("etiqueta-estado-login");
const identidadDocente = document.getElementById("identidad-docente");
const avatarDocente = document.getElementById("avatar-docente");
const nombreDocenteEl = document.getElementById("nombre-docente");
const cargando = document.getElementById("cargando");
const textoCargando = document.getElementById("texto-cargando");
const itemPlantilla = document.getElementById("item-plantilla");
const estadoPlantilla = document.getElementById("estado-plantilla");
const botonGenerarPlantilla = document.getElementById("boton-generar-plantilla");
const botonVerAnuncios = document.getElementById("boton-ver-anuncios");
const itemSesionesDictado = document.getElementById("item-sesiones-dictado");
const estadoSesionesDictado = document.getElementById("estado-sesiones-dictado");
const botonGenerarSesionesDictado = document.getElementById("boton-generar-sesiones-dictado");
const itemCursos = document.getElementById("item-cursos");
const estadoCursosEl = document.getElementById("estado-cursos");
const botonObtenerCursos = document.getElementById("boton-obtener-cursos");
const itemNotas = document.getElementById("item-notas");
const estadoNotasEl = document.getElementById("estado-notas");
const botonObtenerNotas = document.getElementById("boton-obtener-notas");

let intervaloConsultaLogin = null;

// Textos e íconos según la fase/resultado del login, para no repetir la
// lógica en cada lugar donde se actualiza la interfaz.
const TEXTOS_ESTADO = {
  inactivo: {
    clase: "",
    titulo: "INACTIVO",
    descripcion: 'Presiona "Iniciar sesión" para abrir Blackboard y verificar tu acceso.',
    etiqueta: "Inactivo",
  },
  ejecutando: {
    clase: "en-proceso",
    titulo: "EN PROCESO",
    descripcion: "Abriendo el navegador y verificando tu sesión con Blackboard...",
    etiqueta: "En proceso",
  },
  esperando_login_manual: {
    clase: "en-proceso",
    titulo: "ESPERANDO LOGIN MANUAL",
    descripcion:
      "Completa tu usuario, clave y el código de verificación (SMS o correo) en la ventana del " +
      "navegador. Esto seguirá solo apenas termines, sin que tengas que avisar nada aquí.",
    etiqueta: "Esperando MFA",
  },
  ok: {
    clase: "ok",
    titulo: "SESIÓN LISTA",
    descripcion: "Tu sesión quedó guardada. Puedes cerrar el navegador cuando quieras.",
    etiqueta: "Activo",
  },
  aviso: {
    clase: "aviso",
    titulo: "REVISA EL NAVEGADOR",
    descripcion: "No se pudo confirmar el login. Revisa la ventana del navegador antes de cerrarla.",
    etiqueta: "Aviso",
  },
  error: {
    clase: "error",
    titulo: "OCURRIÓ UN ERROR",
    descripcion: "Algo falló durante el login. Revisa el registro de abajo para más detalles.",
    etiqueta: "Error",
  },
};

function detectarResultadoDesdeLogs(logs) {
  const texto = logs.join("\n");
  if (texto.includes("[ERROR]")) return "error";
  if (texto.includes("[AVISO]")) return "aviso";
  if (texto.includes("[OK]")) return "ok";
  return null;
}

function actualizarHeroDeEstado(estado) {
  let clave = estado.fase;

  if (estado.fase === "esperando_cierre" || estado.fase === "terminado") {
    clave = detectarResultadoDesdeLogs(estado.logs) || "ok";
  }

  const textos = TEXTOS_ESTADO[clave] || TEXTOS_ESTADO.inactivo;

  puntoEstado.className = "punto-estado " + textos.clase;
  tituloEstado.className = "titulo-hero " + textos.clase;
  tituloEstado.textContent = textos.titulo;
  descripcionEstado.textContent = textos.descripcion;
  etiquetaEstadoLogin.textContent = textos.etiqueta;
}

async function iniciarLogin() {
  botonIniciarLogin.disabled = true;
  registroLogin.textContent = "";

  const respuesta = await fetch("/api/login/iniciar", { method: "POST" });
  if (!respuesta.ok) {
    const datos = await respuesta.json();
    alert(datos.error || "No se pudo iniciar el login.");
    botonIniciarLogin.disabled = false;
    return;
  }

  intervaloConsultaLogin = setInterval(consultarEstadoLogin, 1000);
}

async function consultarEstadoLogin() {
  const respuesta = await fetch("/api/login/estado");
  const estado = await respuesta.json();

  registroLogin.textContent = estado.logs.join("\n");
  registroLogin.scrollTop = registroLogin.scrollHeight;

  const sesionActiva = estado.fase === "terminado" && (estado.resultado === "ok" || estado.resultado === "activa");

  actualizarHeroDeEstado(estado);
  actualizarCargando(estado);
  actualizarIdentidadDocente(estado, sesionActiva);
  actualizarBloqueoHerramientas(sesionActiva);
  actualizarSesionBlackboardEnLista(sesionActiva);

  botonConfirmarCierre.classList.toggle("oculto", estado.fase !== "esperando_cierre");

  if (estado.fase === "terminado") {
    clearInterval(intervaloConsultaLogin);
    botonIniciarLogin.disabled = false;
  }
}

function actualizarCargando(estado) {
  // El log técnico sigue disponible (colapsado, ver "detalles técnicos"),
  // pero para el docente el indicador principal mientras algo corre es
  // este loader, no el texto crudo del log.
  cargando.classList.toggle("oculto", !estado.en_progreso);
  if (estado.fase === "esperando_login_manual") {
    textoCargando.textContent = "Esperando que completes el login en el navegador...";
  } else {
    textoCargando.textContent = "Esto puede tardar unos segundos...";
  }
}

// Nombre real del docente, detectado en el login de Blackboard (ver
// login.py). Se usa, por ejemplo, para firmar los mensajes de los anuncios
// semanales en vez de tener un nombre fijo.
let nombreDocenteActual = null;

function actualizarIdentidadDocente(estado, sesionActiva) {
  if (sesionActiva && estado.nombre_docente) {
    nombreDocenteEl.textContent = estado.nombre_docente;
    nombreDocenteActual = estado.nombre_docente;
    identidadDocente.classList.remove("oculto");
  } else {
    identidadDocente.classList.add("oculto");
  }

  if (sesionActiva && estado.tiene_avatar) {
    avatarDocente.src = "/api/avatar?t=" + Date.now();
    avatarDocente.classList.remove("oculto");
  } else {
    avatarDocente.classList.add("oculto");
  }
}

// Lista de cursos activos obtenida en esta sesión del navegador (se llena
// cuando "Obtener Cursos Activos" termina con éxito). "Generar Anuncios
// Semanales" se desbloquea en base a esto, no solo con tener sesión.
let cursosObtenidos = [];

// Fechas de inicio/fin configuradas por curso (botón "Configurar fechas" /
// "Editar fechas" en cada tarjeta de "Cursos activos"). "Generar Anuncios
// Semanales" y "Generar Sesiones Dictado" ya no piden estas fechas en sus
// propios formularios: las leen de aquí, y además permanecen bloqueadas
// hasta que al menos un curso tenga sus fechas configuradas.
let cursosFechas = {};

async function cargarCursosFechas() {
  const respuesta = await fetch("/api/cursos/fechas");
  cursosFechas = await respuesta.json();
}

function hayCursoConFechas() {
  return cursosObtenidos.some((curso) => cursosFechas[curso.codigo]);
}

// Horarios de dictado configurados por curso (botón "Agregar horario de
// dictado" / "Editar horario de dictado" en cada tarjeta de "Cursos
// activos"), para saber si mostrar ese botón como "Agregar" o "Editar".
let cursosSesiones = {};

async function cargarCursosSesiones() {
  const respuesta = await fetch("/api/sesiones-dictado");
  cursosSesiones = await respuesta.json();
}

function actualizarBloqueoHerramientas(sesionActiva) {
  botonObtenerCursos.disabled = !sesionActiva;
  itemCursos.classList.toggle("bloqueada", !sesionActiva);
  if (!sesionActiva) {
    estadoCursosEl.textContent = "Inicia sesión primero";
  } else if (estadoCursosEl.textContent === "Inicia sesión primero") {
    estadoCursosEl.textContent = "Disponible";
  }

  actualizarBloqueoPlantilla();
  actualizarBloqueoSesionesDictado();
  actualizarBloqueoNotas();
  actualizarBloqueoProcesarNotasGd();
}

// "Obtener Notas" solo necesita saber qué cursos hay (para elegir uno); a
// diferencia de las otras herramientas, no depende de las fechas del curso:
// los exámenes y sus notas se leen tal como estén hoy en Blackboard.
function actualizarBloqueoNotas() {
  const hayCursos = cursosObtenidos.length > 0;
  botonObtenerNotas.disabled = !hayCursos;
  itemNotas.classList.toggle("bloqueada", !hayCursos);
  estadoNotasEl.textContent = hayCursos ? "Disponible" : "Obtén tus cursos primero";
}

function actualizarBloqueoPlantilla() {
  const hayCursos = cursosObtenidos.length > 0;
  const disponible = hayCursos && hayCursoConFechas();
  botonGenerarPlantilla.disabled = !disponible;
  itemPlantilla.classList.toggle("bloqueada", !disponible);
  estadoPlantilla.textContent = !hayCursos
    ? "Obtén tus cursos primero"
    : !disponible
      ? "Configura las fechas de un curso primero"
      : "Disponible";
}

function actualizarBloqueoSesionesDictado() {
  const hayCursos = cursosObtenidos.length > 0;
  const disponible = hayCursos && hayCursoConFechas();
  botonGenerarSesionesDictado.disabled = !disponible;
  itemSesionesDictado.classList.toggle("bloqueada", !disponible);
  estadoSesionesDictado.textContent = !hayCursos
    ? "Obtén tus cursos primero"
    : !disponible
      ? "Configura las fechas de un curso primero"
      : "Disponible";
}

// Consulta el estado una vez al cargar la página, por si ya se había hecho
// login antes (por ejemplo, si recargas el panel sin cerrarlo).
consultarEstadoLogin();
consultarEstadoCursos();

async function confirmarCierre() {
  botonConfirmarCierre.disabled = true;
  await fetch("/api/login/confirmar-cierre", { method: "POST" });
}

botonIniciarLogin.addEventListener("click", iniciarLogin);
botonConfirmarCierre.addEventListener("click", confirmarCierre);

// --- Sesión de Gestión Docente ---
// Es un portal aparte de Blackboard y no conserva sesión: sus cookies son
// de sesión y su estado vive en el servidor, así que no hay nada que
// guardar entre usos (ver willaq/autenticacion/gestion_docente.py). Lo que
// se guarda es el usuario y la contraseña —cifrados por Windows, en esta
// computadora— y la herramienta vuelve a entrar sola cuando los necesita.
// Por eso "Iniciar sesión" abre un modal en vez de una ventana de navegador.
//
// Al abrir el panel NO se entra al portal a comprobar nada: solo se mira si
// hay credenciales guardadas, que es una lectura de disco. Comprobarlas de
// verdad significa abrir un navegador y hacer login, y hacer eso en cada
// arranque era un gasto inútil, porque de todos modos cada herramienta
// vuelve a iniciar sesión cuando la usas. Si en ese momento el portal las
// rechaza, ahí sí se marcan como inválidas en esta fila.

const puntoSesionBlackboard = document.getElementById("punto-sesion-blackboard");
const estadoSesionBlackboard = document.getElementById("estado-sesion-blackboard");
const puntoSesionGestion = document.getElementById("punto-sesion-gestion");
const estadoSesionGestion = document.getElementById("estado-sesion-gestion");
const botonLoginGestion = document.getElementById("boton-login-gestion");
const registroGestion = document.getElementById("registro-gestion");

// --- Borrar todas las sesiones guardadas (botón arriba de la lista) ---
// Deja el panel como recién instalado: cierra la sesión de Blackboard
// (perfil de navegador) y olvida las credenciales guardadas de Gestión
// Docente, y de paso reinicia todo lo que depende de la lista de cursos
// obtenida con esa sesión (cursos, fechas, anuncios semanales, sesiones de
// dictado, reprogramaciones y notas guardadas). Los feriados NO se tocan:
// no dependen de ninguna sesión.

const botonBorrarTodasSesiones = document.getElementById("boton-borrar-todas-sesiones");
const dialogoConfirmarBorrarSesiones = document.getElementById("dialogo-confirmar-borrar-sesiones");
const mensajeConfirmarBorrarSesiones = document.getElementById("mensaje-confirmar-borrar-sesiones");
const botonConfirmarBorrarSesiones = document.getElementById("boton-confirmar-borrar-sesiones");
const botonCancelarBorrarSesiones = document.getElementById("boton-cancelar-borrar-sesiones");

function confirmarBorrarTodasSesiones() {
  return new Promise((resolve) => {
    mensajeConfirmarBorrarSesiones.textContent =
      "Esto cerrará tu sesión de Blackboard (la próxima vez tendrás que volver a hacer login y el código de " +
      "verificación) y olvidará el usuario y la contraseña guardados de Gestión Docente. También borrará los " +
      "cursos obtenidos y todo lo que depende de ellos: fechas, anuncios semanales, sesiones de dictado, " +
      "reprogramaciones y notas guardadas. Los feriados no se tocan.";

    function aceptar() {
      limpiar();
      dialogoConfirmarBorrarSesiones.close();
      resolve(true);
    }
    function cancelar() {
      limpiar();
      dialogoConfirmarBorrarSesiones.close();
      resolve(false);
    }
    function limpiar() {
      botonConfirmarBorrarSesiones.removeEventListener("click", aceptar);
      botonCancelarBorrarSesiones.removeEventListener("click", cancelar);
    }

    botonConfirmarBorrarSesiones.addEventListener("click", aceptar);
    botonCancelarBorrarSesiones.addEventListener("click", cancelar);
    dialogoConfirmarBorrarSesiones.showModal();
  });
}

botonBorrarTodasSesiones.addEventListener("click", async () => {
  const confirmado = await confirmarBorrarTodasSesiones();
  if (!confirmado) {
    return;
  }

  botonBorrarTodasSesiones.disabled = true;
  try {
    const respuesta = await fetch("/api/sesiones/borrar-todas", { method: "POST" });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      alert(datos.error || "No se pudieron borrar las sesiones.");
    }
  } finally {
    botonBorrarTodasSesiones.disabled = false;
  }

  // Refleja de inmediato en el panel que ya no hay sesión ni cursos, en vez
  // de esperar al próximo sondeo periódico.
  await consultarEstadoLogin();
  await mirarCredencialesGestion();
  await consultarEstadoCursos();
});

const dialogoLoginGestion = document.getElementById("dialogo-login-gestion");
const campoUsuarioGestion = document.getElementById("campo-usuario-gestion");
const campoClaveGestion = document.getElementById("campo-clave-gestion");
const mensajeLoginGestion = document.getElementById("mensaje-login-gestion");
const botonGuardarLoginGestion = document.getElementById("boton-guardar-login-gestion");
const botonOlvidarLoginGestion = document.getElementById("boton-olvidar-login-gestion");
const botonCancelarLoginGestion = document.getElementById("boton-cancelar-login-gestion");

let intervaloConsultaGestion = null;
let sesionGestionActiva = false;

function pintarPuntoSesion(punto, activa) {
  punto.classList.toggle("activa", activa === true);
  punto.classList.toggle("inactiva", activa === false);
}

function actualizarSesionBlackboardEnLista(sesionActiva) {
  estadoSesionBlackboard.textContent = sesionActiva ? "Sesión activa" : "Sin sesión";
  pintarPuntoSesion(puntoSesionBlackboard, sesionActiva);
}

const TEXTOS_GESTION = {
  activa: "Acceso verificado",
  sin_credenciales: "Falta tu usuario y contraseña",
  credenciales: "Accesos inválidos, vuelve a escribirlos",
  error: "No se pudo comprobar",
};

// Deja la fila (y las herramientas que dependen de ella) reflejando si hay
// unas credenciales utilizables o no.
function marcarSesionGestion(utilizable, texto) {
  sesionGestionActiva = utilizable;
  pintarPuntoSesion(puntoSesionGestion, utilizable);
  estadoSesionGestion.textContent = texto;
  botonLoginGestion.textContent = utilizable ? "Cambiar datos" : "Iniciar sesión";
  actualizarBloqueoProcesarNotasGd();
}

function actualizarSesionGestion(estado) {
  registroGestion.textContent = (estado.logs || []).join("\n");

  if (estado.fase === "ejecutando") {
    estadoSesionGestion.textContent = "Entrando a Gestión Docente...";
    botonLoginGestion.disabled = true;
    mensajeLoginGestion.textContent = "Comprobando tus datos contra el portal...";
    return;
  }

  botonLoginGestion.disabled = false;
  marcarSesionGestion(
    estado.sesion_activa === true,
    TEXTOS_GESTION[estado.resultado] || (estado.sesion_activa ? "Acceso verificado" : "Sin verificar")
  );
}

async function consultarEstadoGestion() {
  const respuesta = await fetch("/api/gestion-docente/estado");
  const estado = await respuesta.json();
  actualizarSesionGestion(estado);

  if (!estado.en_progreso && estado.fase === "terminado") {
    clearInterval(intervaloConsultaGestion);
    intervaloConsultaGestion = null;
    terminarIntentoDeLoginGestion(estado);
  }
}

function seguirEstadoGestion() {
  clearInterval(intervaloConsultaGestion);
  intervaloConsultaGestion = setInterval(consultarEstadoGestion, 1000);
}

// Solo mira si hay credenciales guardadas: no entra al portal ni abre
// ningún navegador. Es lo que se hace al abrir el panel.
async function mirarCredencialesGestion() {
  try {
    const respuesta = await fetch("/api/gestion-docente/credenciales");
    const datos = await respuesta.json();
    marcarSesionGestion(
      datos.hay_credenciales === true,
      datos.hay_credenciales ? "Datos guardados" : TEXTOS_GESTION.sin_credenciales
    );
  } catch (error) {
    marcarSesionGestion(false, TEXTOS_GESTION.sin_credenciales);
  }
}

// --- Modal de usuario y contraseña de Gestión Docente ---

// Solo se marca mientras hay un intento lanzado desde el modal, para no
// cerrarlo por el resultado de la comprobación automática del arranque.
let intentandoLoginGestion = false;

async function abrirDialogoLoginGestion() {
  mensajeLoginGestion.textContent = "";
  campoClaveGestion.value = "";
  botonGuardarLoginGestion.disabled = false;

  const respuesta = await fetch("/api/gestion-docente/credenciales");
  const datos = await respuesta.json();
  campoUsuarioGestion.value = datos.usuario || "";
  botonOlvidarLoginGestion.classList.toggle("oculto", !datos.hay_credenciales);

  dialogoLoginGestion.showModal();
  (campoUsuarioGestion.value ? campoClaveGestion : campoUsuarioGestion).focus();
}

async function enviarLoginGestion() {
  const usuario = campoUsuarioGestion.value.trim();
  const clave = campoClaveGestion.value;
  if (!usuario || !clave) {
    mensajeLoginGestion.textContent = "Escribe tu usuario y tu contraseña.";
    return;
  }

  botonGuardarLoginGestion.disabled = true;
  mensajeLoginGestion.textContent = "Comprobando tus datos contra el portal...";

  const respuesta = await fetch("/api/gestion-docente/login/iniciar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario, clave }),
  });
  if (!respuesta.ok) {
    const error = await respuesta.json();
    mensajeLoginGestion.textContent = error.error || "No se pudo iniciar el intento.";
    botonGuardarLoginGestion.disabled = false;
    return;
  }

  intentandoLoginGestion = true;
  seguirEstadoGestion();
}

// Reacciona al resultado del intento hecho desde el modal: si entró, se
// cierra; si no, se queda abierto con el motivo para poder corregir.
function terminarIntentoDeLoginGestion(estado) {
  if (!intentandoLoginGestion) {
    return;
  }
  intentandoLoginGestion = false;
  botonGuardarLoginGestion.disabled = false;

  if (estado.resultado === "activa") {
    campoClaveGestion.value = "";
    mensajeLoginGestion.textContent = "";
    dialogoLoginGestion.close();
    return;
  }
  if (estado.resultado === "credenciales") {
    mensajeLoginGestion.textContent =
      "El portal no aceptó ese usuario o esa contraseña. Revísalos e inténtalo de nuevo.";
    return;
  }
  mensajeLoginGestion.textContent =
    estado.error || "No se pudo comprobar el acceso a Gestión Docente.";
}

botonLoginGestion.addEventListener("click", abrirDialogoLoginGestion);
botonGuardarLoginGestion.addEventListener("click", enviarLoginGestion);
botonCancelarLoginGestion.addEventListener("click", () => {
  campoClaveGestion.value = "";
  dialogoLoginGestion.close();
});
botonOlvidarLoginGestion.addEventListener("click", async () => {
  await fetch("/api/gestion-docente/login/olvidar", { method: "POST" });
  campoUsuarioGestion.value = "";
  campoClaveGestion.value = "";
  botonOlvidarLoginGestion.classList.add("oculto");
  mensajeLoginGestion.textContent = "Se borraron las credenciales guardadas.";
  mirarCredencialesGestion();
});
// Enter en cualquiera de los dos campos equivale a pulsar el botón.
[campoUsuarioGestion, campoClaveGestion].forEach((campo) => {
  campo.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") {
      evento.preventDefault();
      enviarLoginGestion();
    }
  });
});

// --- Procesar Notas Gestión Docente ---
// Por ahora esta herramienta abre la pantalla de registro de notas del
// portal y mantiene la ventana abierta para que el docente trabaje ahí. Lo
// primero que hace es iniciar sesión con las credenciales guardadas, en esa
// misma ventana, así que nunca depende de una sesión anterior. La ventana
// se cierra cuando él la cierra (o con el botón "Cerrar" del panel).

const itemProcesarNotasGd = document.getElementById("item-procesar-notas-gd");
const estadoProcesarNotasGd = document.getElementById("estado-procesar-notas-gd");
const botonProcesarNotasGd = document.getElementById("boton-procesar-notas-gd");

const dialogoNotasGd = document.getElementById("dialogo-procesar-notas-gd");
const campoCursoNotasGd = document.getElementById("campo-curso-notas-gd");
const botonBuscarTiposNotasGd = document.getElementById("boton-buscar-tipos-notas-gd");
const fechaTiposNotasGd = document.getElementById("fecha-tipos-notas-gd");
const listaTiposNotasGd = document.getElementById("lista-tipos-notas-gd");
const mensajeNotasGd = document.getElementById("mensaje-notas-gd");
const cargandoNotasGd = document.getElementById("cargando-notas-gd");
const textoCargandoNotasGd = document.getElementById("texto-cargando-notas-gd");
const registroNotasGd = document.getElementById("registro-notas-gd");
const botonCancelarTiposNotasGd = document.getElementById("boton-cancelar-tipos-notas-gd");
const botonCerrarNotasGd = document.getElementById("boton-cerrar-notas-gd");
const botonVerAlumnosGd = document.getElementById("boton-ver-alumnos-gd");
const resumenAlumnosGd = document.getElementById("resumen-alumnos-gd");
const contenedorTablaAlumnosGd = document.getElementById("contenedor-tabla-alumnos-gd");
const cuerpoTablaAlumnosGd = document.getElementById("cuerpo-tabla-alumnos-gd");

let intervaloProcesarNotasGd = null;
let tiposNotaGdActuales = [];
let alumnosGdActuales = [];
let calculosGdGuardados = {};
let fechaTiposNotaGdActual = null;

// Esta herramienta no depende de nada más: se puede abrir siempre. Lo único
// que la deshabilita es que ya haya una búsqueda en curso. Si falta algo
// (cursos o credenciales), se dice dentro del propio diálogo, que es donde
// el docente puede hacer algo al respecto.
function actualizarBloqueoProcesarNotasGd() {
  const trabajando = intervaloProcesarNotasGd !== null;
  botonProcesarNotasGd.disabled = trabajando;
  itemProcesarNotasGd.classList.remove("bloqueada");
  if (!trabajando) {
    estadoProcesarNotasGd.textContent = "Disponible";
  }
}

function cursoNotasGdSeleccionado() {
  return cursosObtenidos.find((curso) => curso.codigo === campoCursoNotasGd.value);
}

function renderizarTiposNotaGd() {
  fechaTiposNotasGd.textContent = fechaTiposNotaGdActual
    ? `Datos obtenidos el ${fechaLegibleNotas(fechaTiposNotaGdActual)}`
    : "";

  listaTiposNotasGd.innerHTML = "";
  if (tiposNotaGdActuales.length === 0) {
    const item = document.createElement("li");
    item.className = "mensaje-cursos";
    item.textContent = 'Todavía no hay tipos de nota. Pulsa "Obtener datos".';
    listaTiposNotasGd.appendChild(item);
  } else {
    for (const tipo of tiposNotaGdActuales) {
      listaTiposNotasGd.appendChild(crearFilaTipoNotaGd(tipo));
    }
  }

  // La lista de alumnos viene del mismo viaje que los tipos, así que se
  // muestra junto a ellos.
  botonVerAlumnosGd.disabled = alumnosGdActuales.length === 0;
  resumenAlumnosGd.textContent = alumnosGdActuales.length
    ? `${alumnosGdActuales.length} alumno(s) leídos del portal`
    : "Todavía no hay alumnos del portal";
  contenedorTablaAlumnosGd.classList.add("oculto");
}

function crearFilaTipoNotaGd(tipo) {
  const guardado = calculosGdGuardados[tipo.nombre];

  const item = document.createElement("li");
  item.className = "item-tipo-nota";

  const datos = document.createElement("div");
  const nombre = document.createElement("p");
  nombre.className = "nombre-tipo-nota";
  nombre.textContent = tipo.nombre;

  const detalle = document.createElement("p");
  detalle.className = "detalle-tipo-nota";
  detalle.textContent = guardado
    ? `${guardado.operacion === "suma" ? "Suma" : "Promedio"} de: ${(guardado.elementos || []).join(", ")}`
    : "Sin configurar";
  datos.append(nombre, detalle);

  const botonProcesar = document.createElement("button");
  botonProcesar.type = "button";
  botonProcesar.className = "boton-pequeno";
  botonProcesar.textContent = "Procesar";
  botonProcesar.addEventListener("click", () => abrirDialogoProcesarTipoGd(tipo));

  item.append(datos, botonProcesar);
  return item;
}

function verAlumnosGd() {
  cuerpoTablaAlumnosGd.innerHTML = "";
  alumnosGdActuales.forEach((alumno, indice) => {
    const fila = document.createElement("tr");
    const valores = [
      indice + 1,
      alumno.codigo || "",
      alumno.nombres || alumno.nombre || alumno,
      alumno.ap_materno || "",
      alumno.ap_paterno || "",
      alumno.nota_actual === undefined ? "" : alumno.nota_actual,
    ];
    for (const valor of valores) {
      const celda = document.createElement("td");
      celda.textContent = valor;
      fila.appendChild(celda);
    }
    cuerpoTablaAlumnosGd.appendChild(fila);
  });
  contenedorTablaAlumnosGd.classList.toggle(
    "oculto",
    !contenedorTablaAlumnosGd.classList.contains("oculto")
  );
}

async function cargarTiposNotaGdGuardados() {
  const curso = cursoNotasGdSeleccionado();
  tiposNotaGdActuales = [];
  alumnosGdActuales = [];
  calculosGdGuardados = {};
  fechaTiposNotaGdActual = null;

  if (curso) {
    try {
      const respuesta = await fetch(
        `/api/gestion-docente/procesar-notas/guardados/${encodeURIComponent(curso.codigo)}`
      );
      const datos = await respuesta.json();
      tiposNotaGdActuales = datos.tipos || [];
      alumnosGdActuales = datos.alumnos || [];
      calculosGdGuardados = datos.calculos || {};
      fechaTiposNotaGdActual = datos.obtenido_en;
    } catch (error) {
      // Sin nada guardado, la lista queda vacía y ya invita a obtener datos.
    }
  }

  renderizarTiposNotaGd();
}

const TEXTOS_ERROR_NOTAS_GD = {
  sin_credenciales: 'Falta tu usuario y contraseña: usa "Iniciar sesión" en la tarjeta de sesiones.',
  credenciales: "El portal rechazó tu usuario o contraseña; vuelve a escribirlos.",
};

async function consultarEstadoProcesarNotasGd() {
  const respuesta = await fetch("/api/gestion-docente/procesar-notas/estado");
  const estado = await respuesta.json();
  registroNotasGd.textContent = (estado.logs || []).join("\n");

  if (estado.fase === "esperando_login_manual") {
    // El portal está pidiendo el token: ese paso lo hace el docente en la
    // ventana del navegador, así que aquí solo se avisa y se espera.
    estadoProcesarNotasGd.textContent = "Esperando el token";
    textoCargandoNotasGd.textContent =
      'Escribe el token en la ventana, pulsa "Validar token" y acepta el modal...';
    return;
  }
  if (estado.fase !== "terminado") {
    estadoProcesarNotasGd.textContent = "Entrando al portal...";
    return;
  }

  clearInterval(intervaloProcesarNotasGd);
  intervaloProcesarNotasGd = null;
  cargandoNotasGd.classList.add("oculto");
  botonCancelarTiposNotasGd.classList.add("oculto");
  botonBuscarTiposNotasGd.disabled = false;

  if (estado.resultado === "sin_credenciales" || estado.resultado === "credenciales") {
    // Es aquí, al usar el portal de verdad, donde se descubre que los datos
    // guardados no sirven: se marca en la fila de sesión para que el docente
    // los vuelva a escribir.
    marcarSesionGestion(false, TEXTOS_GESTION[estado.resultado]);
    mensajeNotasGd.textContent = TEXTOS_ERROR_NOTAS_GD[estado.resultado];
  } else if (estado.resultado === "ok") {
    mensajeNotasGd.textContent = "";
    await cargarTiposNotaGdGuardados();
  } else {
    mensajeNotasGd.textContent =
      estado.error || "No se pudieron obtener los tipos de nota de Gestión Docente.";
  }
  actualizarBloqueoProcesarNotasGd();
}

async function buscarTiposNotaEnGestionDocente() {
  const curso = cursoNotasGdSeleccionado();
  if (!curso) {
    mensajeNotasGd.textContent =
      cursosObtenidos.length === 0
        ? 'No hay cursos para elegir: usa "Obtener Cursos Activos" primero.'
        : "Elige un curso primero.";
    return;
  }
  if (!sesionGestionActiva) {
    mensajeNotasGd.textContent =
      'Falta tu usuario y contraseña de Gestión Docente: usa "Iniciar sesión" en la tarjeta de sesiones.';
    return;
  }

  mensajeNotasGd.textContent = "";
  registroNotasGd.textContent = "";
  textoCargandoNotasGd.textContent = "Entrando a Gestión Docente...";
  cargandoNotasGd.classList.remove("oculto");
  botonBuscarTiposNotasGd.disabled = true;

  const respuesta = await fetch("/api/gestion-docente/procesar-notas/tipos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(curso),
  });
  if (!respuesta.ok) {
    const error = await respuesta.json();
    mensajeNotasGd.textContent = error.error || "No se pudo iniciar la búsqueda.";
    cargandoNotasGd.classList.add("oculto");
    botonBuscarTiposNotasGd.disabled = false;
    return;
  }

  botonCancelarTiposNotasGd.classList.remove("oculto");
  clearInterval(intervaloProcesarNotasGd);
  intervaloProcesarNotasGd = setInterval(consultarEstadoProcesarNotasGd, 1000);
  actualizarBloqueoProcesarNotasGd();
}

// Dos secciones del mismo curso (ej. dos comisiones de "GDAT5463 GESTION
// DE DATOS MASIVOS") comparten el mismo nombre, así que un <select> que
// solo muestre curso.nombre no deja saber cuál es cuál. curso.codigo (ej.
// "CIBERTEC.GDAT5463.202609202611.LK137097") sí es único por sección: se
// usa su último segmento, con el que Blackboard identifica esa sección en
// concreto, como distintivo corto entre paréntesis.
function etiquetaCurso(curso) {
  const codigo = curso.codigo || "";
  const partes = codigo.split(".");
  const seccion = partes[partes.length - 1];
  return seccion ? `${curso.nombre} (${seccion})` : curso.nombre;
}

function abrirDialogoNotasGd() {
  campoCursoNotasGd.innerHTML = "";
  for (const curso of cursosObtenidos) {
    const opcion = document.createElement("option");
    opcion.value = curso.codigo;
    opcion.textContent = etiquetaCurso(curso);
    campoCursoNotasGd.appendChild(opcion);
  }

  mensajeNotasGd.textContent = "";
  registroNotasGd.textContent = "";
  cargandoNotasGd.classList.add("oculto");
  dialogoNotasGd.showModal();
  cargarTiposNotaGdGuardados();
}

botonProcesarNotasGd.addEventListener("click", abrirDialogoNotasGd);
// Cambiar de curso no entra al portal: solo muestra lo ya guardado.
campoCursoNotasGd.addEventListener("change", () => {
  mensajeNotasGd.textContent = "";
  cargarTiposNotaGdGuardados();
});
botonBuscarTiposNotasGd.addEventListener("click", buscarTiposNotaEnGestionDocente);
botonVerAlumnosGd.addEventListener("click", verAlumnosGd);
botonCancelarTiposNotasGd.addEventListener("click", async () => {
  botonCancelarTiposNotasGd.disabled = true;
  await fetch("/api/gestion-docente/procesar-notas/cerrar", { method: "POST" });
  botonCancelarTiposNotasGd.disabled = false;
});
botonCerrarNotasGd.addEventListener("click", () => dialogoNotasGd.close());

// --- Procesar un tipo de nota: de las notas de Blackboard a la casilla ---
// Aquí se decide de qué se compone cada nota de Gestión Docente. No se
// puede adivinar: que "T1" salga del promedio de dos trabajos de Blackboard
// es una decisión del docente, así que se le pregunta y se guarda.
// Importante: esto calcula y muestra, pero no registra nada en el portal.

const dialogoProcesarTipoGd = document.getElementById("dialogo-procesar-tipo-gd");
const tituloProcesarTipoGd = document.getElementById("titulo-procesar-tipo-gd");
const listaElementosBlackboardGd = document.getElementById("lista-elementos-blackboard-gd");
const filaOperacionGd = document.getElementById("fila-operacion-gd");
const campoOperacionGd = document.getElementById("campo-operacion-gd");
const mensajeProcesarTipoGd = document.getElementById("mensaje-procesar-tipo-gd");
const resumenProcesarTipoGd = document.getElementById("resumen-procesar-tipo-gd");
const encabezadoTablaProcesarGd = document.getElementById("encabezado-tabla-procesar-gd");
const contenedorTablaProcesarGd = document.getElementById("contenedor-tabla-procesar-gd");
const cuerpoTablaProcesarGd = document.getElementById("cuerpo-tabla-procesar-gd");
const botonProcesarTipoGd = document.getElementById("boton-procesar-tipo-gd");
const botonCerrarProcesarTipoGd = document.getElementById("boton-cerrar-procesar-tipo-gd");
const registroProcesarTipoGd = document.getElementById("registro-procesar-tipo-gd");

let tipoGdEnProceso = null;
// Mientras se arma el modal se cambian casillas y combo por código; sin
// esto, cada uno de esos cambios dispararía su propio cálculo.
let armandoModalProcesarGd = false;
// Cada cálculo lleva número: si el docente cambia algo mientras uno está en
// vuelo, la respuesta que llegue tarde se descarta. Sin esto, desmarcar dos
// casillas seguidas dejaba a la vista el resultado de la primera, que ya no
// correspondía a lo marcado.
let numeroDeCalculoGd = 0;

function elementosBlackboardElegidos() {
  return Array.from(
    listaElementosBlackboardGd.querySelectorAll("input[type=checkbox]:checked")
  ).map((casilla) => casilla.value);
}

// La pregunta de suma o promedio solo tiene sentido con más de una nota.
function actualizarOperacionGd() {
  const varias = elementosBlackboardElegidos().length > 1;
  filaOperacionGd.classList.toggle("oculto", !varias);
  // Con una sola nota no hay nada que combinar: se usa la primera opción
  // del combo, que es la que el docente ve por defecto.
  if (!varias) {
    campoOperacionGd.selectedIndex = 0;
  }
}

// Cualquier cambio (marcar, desmarcar, cambiar suma/promedio) recalcula.
function alCambiarAlgoDelProcesoGd() {
  if (armandoModalProcesarGd) {
    return;
  }
  actualizarOperacionGd();
  calcularNotaTipoGd();
}

async function abrirDialogoProcesarTipoGd(tipo) {
  const curso = cursoNotasGdSeleccionado();
  if (!curso) {
    return;
  }

  tipoGdEnProceso = tipo;
  armandoModalProcesarGd = true;
  tituloProcesarTipoGd.textContent = `Procesar ${tipo.nombre}`;
  mensajeProcesarTipoGd.textContent = "";
  resumenProcesarTipoGd.classList.add("oculto");
  contenedorTablaProcesarGd.classList.add("oculto");
  cuerpoTablaProcesarGd.innerHTML = "";
  listaElementosBlackboardGd.innerHTML = "";

  // Las opciones son las notas ya descargadas de Blackboard para ese curso:
  // no tiene sentido ofrecer un examen del que todavía no hay notas.
  let notasBlackboard = {};
  try {
    const respuesta = await fetch(`/api/notas/guardadas/${encodeURIComponent(curso.codigo)}`);
    const datos = await respuesta.json();
    notasBlackboard = datos.notas || {};
  } catch (error) {
    notasBlackboard = {};
  }

  const nombres = Object.keys(notasBlackboard);
  if (nombres.length === 0) {
    const item = document.createElement("li");
    item.className = "mensaje-cursos";
    item.textContent =
      'Todavía no hay notas descargadas de Blackboard para este curso: usa "Obtener Notas Blackboard" primero.';
    listaElementosBlackboardGd.appendChild(item);
  }

  const guardado = calculosGdGuardados[tipo.nombre] || {};
  for (const nombre of nombres) {
    const item = document.createElement("li");
    item.className = "item-tipo-nota";

    const etiqueta = document.createElement("label");
    etiqueta.className = "campo-casilla";
    const casilla = document.createElement("input");
    casilla.type = "checkbox";
    casilla.value = nombre;
    casilla.checked = (guardado.elementos || []).includes(nombre);
    casilla.addEventListener("change", alCambiarAlgoDelProcesoGd);

    const texto = document.createElement("span");
    const cuantos = (notasBlackboard[nombre].alumnos || []).length;
    texto.textContent = `${nombre} (${cuantos} alumno(s))`;

    etiqueta.append(casilla, texto);
    item.appendChild(etiqueta);
    listaElementosBlackboardGd.appendChild(item);
  }

  // Sin nada guardado se usa la primera opción del combo, que es la que se
  // ve por defecto; con algo guardado, lo que el docente eligió la vez
  // anterior.
  campoOperacionGd.value = guardado.operacion || campoOperacionGd.options[0].value;
  actualizarOperacionGd();
  armandoModalProcesarGd = false;

  dialogoProcesarTipoGd.showModal();
  // Si ya venía configurado, se muestra el resultado de entrada, sin tener
  // que pulsar nada.
  calcularNotaTipoGd();
}

const TEXTOS_ESTADO_CALCULO = {
  ok: "",
  incompleto: "Le falta alguna de las notas elegidas",
  sin_nota: "Sin ninguna nota puesta",
  sin_coincidencia: "No se encontró en Blackboard",
};

function observacionDeFila(fila) {
  const base = TEXTOS_ESTADO_CALCULO[fila.estado] || "";
  // Cuando no se emparejó pero había alguien parecido, se dice quién: casi
  // siempre es un nombre escrito distinto y conviene poder revisarlo.
  if (fila.estado === "sin_coincidencia" && fila.sugerencia) {
    return `${base} (lo más parecido: ${fila.sugerencia}, ${fila.parecido_sugerencia}%)`;
  }
  return base;
}

// Verde al 100%, y va cayendo a rojo a medida que el nombre se parece
// menos. Por debajo de 60% ya es todo rojo: ahí no hay parecido que valga.
function colorDeCoincidencia(porcentaje) {
  const tono = Math.max(0, Math.min(1, (porcentaje - 60) / 40)) * 120;
  return `hsl(${tono}, 65%, 45%)`;
}

function celdaCoincidencia(porcentaje) {
  const celda = document.createElement("td");
  const caja = document.createElement("div");
  caja.className = "barra-coincidencia";

  const relleno = document.createElement("span");
  relleno.className = "relleno-coincidencia";
  relleno.style.width = `${porcentaje}%`;
  relleno.style.backgroundColor = colorDeCoincidencia(porcentaje);

  const texto = document.createElement("span");
  texto.className = "texto-coincidencia";
  texto.textContent = `${porcentaje}%`;

  caja.append(relleno);
  celda.append(caja, texto);
  return celda;
}

function mostrarCalculoGd(resultado) {
  const elementos = resultado.elementos || [];

  // Se muestran los dos nombres, uno al lado del otro: así se ve de un
  // vistazo con quién emparejó el cruce y si se equivocó de persona.
  encabezadoTablaProcesarGd.innerHTML = "";
  const titulos = ["#", "Blackboard", "Gestión Docente", "Coincidencia", ...elementos, "Nota final", "Observación"];
  for (const titulo of titulos) {
    const celda = document.createElement("th");
    celda.textContent = titulo;
    encabezadoTablaProcesarGd.appendChild(celda);
  }

  cuerpoTablaProcesarGd.innerHTML = "";
  (resultado.filas || []).forEach((fila, indice) => {
    const tr = document.createElement("tr");

    for (const valor of [indice + 1, fila.nombre_bb || "—", fila.nombre_gd || fila.nombre]) {
      const td = document.createElement("td");
      td.textContent = valor;
      tr.appendChild(td);
    }

    tr.appendChild(celdaCoincidencia(fila.coincidencia || 0));

    const resto = [
      ...elementos.map((e) => (fila.detalle[e] === null ? "—" : fila.detalle[e])),
      fila.nota === null ? "—" : fila.nota,
      observacionDeFila(fila),
    ];
    for (const valor of resto) {
      const td = document.createElement("td");
      td.textContent = valor;
      tr.appendChild(td);
    }
    cuerpoTablaProcesarGd.appendChild(tr);
  });

  const conNota = (resultado.filas || []).filter((f) => f.nota !== null).length;
  const total = (resultado.filas || []).length;
  const sobran = (resultado.sin_encontrar || []).length;
  resumenProcesarTipoGd.textContent =
    `${conNota} de ${total} alumno(s) del portal quedaron con nota ` +
    `(${resultado.operacion === "suma" ? "suma" : "promedio"} de ${elementos.join(", ")}).` +
    (sobran
      ? ` ${sobran} alumno(s) de Blackboard no están en el portal: ${resultado.sin_encontrar.join(", ")}.`
      : "");
  resumenProcesarTipoGd.classList.remove("oculto");
  contenedorTablaProcesarGd.classList.remove("oculto");
}

function limpiarCalculoGd() {
  resumenProcesarTipoGd.classList.add("oculto");
  contenedorTablaProcesarGd.classList.add("oculto");
  cuerpoTablaProcesarGd.innerHTML = "";
}

// Se dispara sola con cada cambio, así que no hay botón de calcular: lo que
// se ve en pantalla siempre corresponde a lo que está marcado ahora.
async function calcularNotaTipoGd() {
  const curso = cursoNotasGdSeleccionado();
  const elementos = elementosBlackboardElegidos();
  if (!curso || !tipoGdEnProceso) {
    return;
  }

  const miNumero = ++numeroDeCalculoGd;

  if (elementos.length === 0) {
    // Sin nada marcado no hay nota que armar: se limpia en vez de dejar a
    // la vista un resultado que ya no corresponde a lo elegido.
    limpiarCalculoGd();
    botonProcesarTipoGd.disabled = true;
    mensajeProcesarTipoGd.textContent = "Marca al menos una nota de Blackboard.";
    return;
  }

  mensajeProcesarTipoGd.textContent = "Calculando...";
  const respuesta = await fetch("/api/gestion-docente/procesar-notas/calcular", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      codigo_curso: curso.codigo,
      tipo_gd: tipoGdEnProceso.nombre,
      elementos,
      operacion: elementos.length > 1 ? campoOperacionGd.value : campoOperacionGd.options[0].value,
    }),
  });
  const datos = await respuesta.json();
  // Llegó tarde: el docente ya cambió algo y hay otro cálculo mandando.
  if (miNumero !== numeroDeCalculoGd) {
    return;
  }
  if (!respuesta.ok) {
    limpiarCalculoGd();
    botonProcesarTipoGd.disabled = true;
    mensajeProcesarTipoGd.textContent = datos.error || "No se pudo calcular.";
    return;
  }

  mensajeProcesarTipoGd.textContent = "";
  botonProcesarTipoGd.disabled = false;
  mostrarCalculoGd(datos);
}

campoOperacionGd.addEventListener("change", alCambiarAlgoDelProcesoGd);

// --- Escribir las notas calculadas en la pantalla del portal ---
// Repite el recorrido de "Obtener datos" (con su token y su check), pero
// eligiendo en el combo el tipo que se está procesando, y deja escritas las
// notas SIN guardarlas: la ventana queda abierta para que el docente las
// revise y la cierre él.

let intervaloEscribirNotasGd = null;

async function seguirEscrituraDeNotasGd() {
  const respuesta = await fetch("/api/gestion-docente/procesar-notas/estado");
  const estado = await respuesta.json();
  registroProcesarTipoGd.textContent = (estado.logs || []).join("\n");

  if (estado.fase === "esperando_login_manual") {
    mensajeProcesarTipoGd.textContent =
      'Escribe el token en la ventana, pulsa "Validar token" y acepta el modal...';
    return;
  }
  if (estado.fase !== "terminado") {
    mensajeProcesarTipoGd.textContent = "Entrando a Gestión Docente...";
    return;
  }

  clearInterval(intervaloEscribirNotasGd);
  intervaloEscribirNotasGd = null;
  botonProcesarTipoGd.disabled = false;
  actualizarBloqueoProcesarNotasGd();

  mensajeProcesarTipoGd.textContent =
    estado.resultado === "ok"
      ? "Listo: las notas quedaron puestas en la ventana y no se guardó nada. Revísalas y guarda tú."
      : estado.error || "No se pudieron escribir las notas en Gestión Docente.";
}

async function escribirNotasEnPortal() {
  const curso = cursoNotasGdSeleccionado();
  const elementos = elementosBlackboardElegidos();
  if (!curso || !tipoGdEnProceso || elementos.length === 0) {
    return;
  }

  botonProcesarTipoGd.disabled = true;
  mensajeProcesarTipoGd.textContent = "Entrando a Gestión Docente...";

  const respuesta = await fetch("/api/gestion-docente/procesar-notas/escribir", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      curso,
      tipo_gd: tipoGdEnProceso.nombre,
      elementos,
      operacion: elementos.length > 1 ? campoOperacionGd.value : campoOperacionGd.options[0].value,
    }),
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) {
    mensajeProcesarTipoGd.textContent = datos.error || "No se pudo empezar.";
    botonProcesarTipoGd.disabled = false;
    return;
  }

  clearInterval(intervaloEscribirNotasGd);
  intervaloEscribirNotasGd = setInterval(seguirEscrituraDeNotasGd, 1000);
}

botonProcesarTipoGd.addEventListener("click", escribirNotasEnPortal);
botonCerrarProcesarTipoGd.addEventListener("click", () => {
  dialogoProcesarTipoGd.close();
  // Al volver, la lista de tipos muestra la configuración recién guardada.
  cargarTiposNotaGdGuardados();
});

// Al abrir el panel solo se mira si hay credenciales guardadas; entrar al
// portal a comprobarlas se hace recién cuando hace falta usarlo.
actualizarBloqueoProcesarNotasGd();
mirarCredencialesGestion();

// --- Generar Anuncios Semanales ---
// Por ahora, este asistente solo junta los datos y los guarda (ver
// willaq/anuncios/semanal.py); calcular las fechas de cada semana y
// generar el Excel es un paso futuro.

const dialogoAnuncios = document.getElementById("dialogo-anuncios-semanales");
const campoCurso = document.getElementById("campo-curso");
const campoDiaInicio = document.getElementById("campo-dia-inicio");
const campoHoraInicio = document.getElementById("campo-hora-inicio");
const campoDiaFin = document.getElementById("campo-dia-fin");
const campoHoraFin = document.getElementById("campo-hora-fin");
const mensajeAsistenteAnuncios = document.getElementById("mensaje-asistente-anuncios");
const botonGuardarAnuncios = document.getElementById("boton-guardar-anuncios-semanales");
const botonCancelarAnuncios = document.getElementById("boton-cancelar-anuncios-semanales");
const campoConfirmarFechaPasada = document.getElementById("campo-confirmar-fecha-pasada");
const casillaConfirmarFechaPasada = document.getElementById("casilla-confirmar-fecha-pasada");
const campoRegularizarFechaManual = document.getElementById("campo-regularizar-fecha-manual");
const casillaRegularizarFechaManual = document.getElementById("casilla-regularizar-fecha-manual");
const campoFechaRegularizacionManual = document.getElementById("campo-fecha-regularizacion-manual");
const campoFechaRegularizacion = document.getElementById("campo-fecha-regularizacion");
const casillaEliminarAnunciosExistentes = document.getElementById("casilla-eliminar-anuncios-existentes");
const dialogoGuardadoOk = document.getElementById("dialogo-guardado-ok");
const botonCerrarGuardadoOk = document.getElementById("boton-cerrar-guardado-ok");

const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const CAMPOS_REQUERIDOS_ANUNCIOS = [
  "curso_codigo",
  "curso_nombre",
  "dia_inicio_semana",
  "hora_inicio_semana",
  "dia_fin_semana",
  "hora_fin_semana",
];

// Fecha de hoy en formato YYYY-MM-DD, en hora local (no UTC, para que no se
// corra un día según el huso horario del docente).
function fechaHoyISO() {
  const ahora = new Date();
  const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

// Las casillas de "regularizar" (desde el inicio real del curso, o desde
// una fecha manual) solo tienen sentido -y solo se muestran- cuando la
// fecha de inicio del curso elegido (ver cursosFechas, cargada desde
// "Cursos activos") ya pasó. Son mutuamente excluyentes: solo una puede
// estar marcada a la vez.
function actualizarVisibilidadCasillaFechaPasada() {
  const fechasCurso = cursosFechas[campoCurso.value];
  const fechaInicioCurso = fechasCurso ? fechasCurso.fecha_inicio_curso : "";
  const fechaPasada = Boolean(fechaInicioCurso) && fechaInicioCurso < fechaHoyISO();
  campoConfirmarFechaPasada.classList.toggle("oculto", !fechaPasada);
  campoRegularizarFechaManual.classList.toggle("oculto", !fechaPasada);
  if (!fechaPasada) {
    casillaConfirmarFechaPasada.checked = false;
    casillaRegularizarFechaManual.checked = false;
  }
  actualizarVisibilidadFechaRegularizacionManual();
}

function actualizarVisibilidadFechaRegularizacionManual() {
  campoFechaRegularizacionManual.classList.toggle("oculto", !casillaRegularizarFechaManual.checked);
  if (!casillaRegularizarFechaManual.checked) {
    establecerFecha("campo-fecha-regularizacion", "");
  }
}

casillaConfirmarFechaPasada.addEventListener("change", () => {
  if (casillaConfirmarFechaPasada.checked) {
    casillaRegularizarFechaManual.checked = false;
    actualizarVisibilidadFechaRegularizacionManual();
  }
});

casillaRegularizarFechaManual.addEventListener("change", () => {
  if (casillaRegularizarFechaManual.checked) {
    casillaConfirmarFechaPasada.checked = false;
  }
  actualizarVisibilidadFechaRegularizacionManual();
});

function llenarSelectDeDias(select) {
  select.innerHTML = "";
  for (const dia of DIAS_SEMANA) {
    const opcion = document.createElement("option");
    opcion.value = dia.toLowerCase();
    opcion.textContent = dia;
    select.appendChild(opcion);
  }
}

llenarSelectDeDias(campoDiaInicio);
llenarSelectDeDias(campoDiaFin);

// Trae la configuración ya guardada de este curso (si existe) y llena el
// formulario con ella, para que el docente no tenga que volver a escribir
// todo si ya había configurado este curso antes. Si no hay nada guardado,
// deja el formulario en blanco (con el primer día de la semana por defecto).
//
// Si ya había una configuración guardada, "Ver anuncios" se habilita de
// una vez: no hace falta volver a darle "Guardar" solo para poder verla.
async function precargarConfiguracionGuardada(codigoCurso) {
  mensajeAsistenteAnuncios.textContent = "";

  let configuracion = null;
  if (codigoCurso) {
    const respuesta = await fetch(`/api/anuncios-semanales/${encodeURIComponent(codigoCurso)}`);
    const datos = await respuesta.json();
    if (datos && datos.curso_codigo) {
      configuracion = datos;
    }
  }

  campoDiaInicio.value = configuracion ? configuracion.dia_inicio_semana : campoDiaInicio.options[0].value;
  campoHoraInicio.value = configuracion ? configuracion.hora_inicio_semana : "";
  campoDiaFin.value = configuracion ? configuracion.dia_fin_semana : campoDiaFin.options[0].value;
  campoHoraFin.value = configuracion ? configuracion.hora_fin_semana : "";
  casillaConfirmarFechaPasada.checked = configuracion ? Boolean(configuracion.confirmar_fecha_pasada) : false;
  casillaRegularizarFechaManual.checked = configuracion ? Boolean(configuracion.regularizar_fecha_manual) : false;
  establecerFecha("campo-fecha-regularizacion", configuracion ? configuracion.fecha_regularizacion_manual || "" : "");
  casillaEliminarAnunciosExistentes.checked = configuracion ? Boolean(configuracion.eliminar_anuncios_existentes) : false;

  actualizarVisibilidadCasillaFechaPasada();

  if (configuracion) {
    configuracionAnunciosActual = configuracion;
    botonVerAnuncios.disabled = false;
  }
}

function abrirAsistenteAnuncios() {
  campoCurso.innerHTML = "";
  // Solo se listan los cursos que ya tienen fecha de inicio/fin configurada
  // desde "Cursos activos": este asistente ya no las pide.
  for (const curso of cursosObtenidos) {
    if (!cursosFechas[curso.codigo]) continue;
    const opcion = document.createElement("option");
    opcion.value = curso.codigo;
    opcion.textContent = etiquetaCurso(curso);
    campoCurso.appendChild(opcion);
  }

  mensajeAsistenteAnuncios.textContent = "";
  botonVerAnuncios.disabled = true;
  precargarConfiguracionGuardada(campoCurso.value);
  actualizarVisibilidadCasillaFechaPasada();
  dialogoAnuncios.showModal();
}

campoCurso.addEventListener("change", () => {
  botonVerAnuncios.disabled = true;
  precargarConfiguracionGuardada(campoCurso.value);
});

async function guardarAnunciosSemanales() {
  const cursoSeleccionado = cursosObtenidos.find((curso) => curso.codigo === campoCurso.value);

  const datos = {
    curso_codigo: campoCurso.value,
    curso_nombre: cursoSeleccionado ? cursoSeleccionado.nombre : "",
    dia_inicio_semana: campoDiaInicio.value,
    hora_inicio_semana: campoHoraInicio.value,
    dia_fin_semana: campoDiaFin.value,
    hora_fin_semana: campoHoraFin.value,
    confirmar_fecha_pasada: casillaConfirmarFechaPasada.checked,
    regularizar_fecha_manual: casillaRegularizarFechaManual.checked,
    fecha_regularizacion_manual: campoFechaRegularizacion.value,
    eliminar_anuncios_existentes: casillaEliminarAnunciosExistentes.checked,
  };

  const faltaAlgo = CAMPOS_REQUERIDOS_ANUNCIOS.some((campo) => !datos[campo]);
  if (faltaAlgo) {
    mensajeAsistenteAnuncios.textContent = "Completa todos los campos antes de guardar.";
    return;
  }

  if (datos.dia_inicio_semana === datos.dia_fin_semana) {
    mensajeAsistenteAnuncios.textContent = "El día de inicio y el día de fin de semana no pueden ser el mismo.";
    return;
  }

  const indiceInicio = DIAS_SEMANA.findIndex((dia) => dia.toLowerCase() === datos.dia_inicio_semana);
  const indiceFin = DIAS_SEMANA.findIndex((dia) => dia.toLowerCase() === datos.dia_fin_semana);
  if (indiceInicio >= indiceFin) {
    mensajeAsistenteAnuncios.textContent =
      "El día de anuncio de inicio de semana debe ser antes que el día de anuncio de fin de semana.";
    return;
  }

  if (datos.regularizar_fecha_manual && !datos.fecha_regularizacion_manual) {
    mensajeAsistenteAnuncios.textContent = "Selecciona la fecha desde la cual deseas regularizar.";
    return;
  }

  botonGuardarAnuncios.disabled = true;
  const respuesta = await fetch("/api/anuncios-semanales/guardar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const resultado = await respuesta.json();
  botonGuardarAnuncios.disabled = false;

  if (resultado.estado !== "ok") {
    mensajeAsistenteAnuncios.textContent = resultado.error || "No se pudo guardar la configuración.";
    return;
  }

  mensajeAsistenteAnuncios.textContent = "";
  configuracionAnunciosActual = datos;
  botonVerAnuncios.disabled = false;
  dialogoGuardadoOk.showModal();
}

botonCerrarGuardadoOk.addEventListener("click", () => dialogoGuardadoOk.close());

botonGenerarPlantilla.addEventListener("click", abrirAsistenteAnuncios);
botonGuardarAnuncios.addEventListener("click", guardarAnunciosSemanales);
botonCancelarAnuncios.addEventListener("click", () => dialogoAnuncios.close());

// --- Ver anuncios (grilla generada a partir de lo guardado) ---
// Por ahora el mensaje es de relleno (aleatorio); fecha, hora y semanas se
// calculan de verdad a partir de la última configuración guardada en el
// asistente. Cada clic en "Ver anuncios" vuelve a generar la grilla desde
// cero, así que si se guarda una configuración distinta, se refleja sola.

const dialogoVerAnuncios = document.getElementById("dialogo-ver-anuncios");
const cuerpoTablaAnuncios = document.getElementById("cuerpo-tabla-anuncios");
const botonCerrarVerAnuncios = document.getElementById("boton-cerrar-ver-anuncios");
const botonGenerarEnBlackboard = document.getElementById("boton-generar-en-blackboard");

// Última configuración guardada con éxito en el asistente (ver
// guardarAnunciosSemanales); "Ver anuncios" solo se habilita después de
// guardar, así que siempre habrá algo aquí cuando se pueda hacer clic.
let configuracionAnunciosActual = null;

// Base de 20 mensajes de relleno para "Inicio" y 20 para "Fin", uno por
// cada semana ordinal del curso (1ra a 20va). Se usan en orden según el
// número real de semana: si el curso tiene 10 semanas, se usan las
// primeras 10 de esta base.
const ORDINALES_SEMANA = [
  "Primera", "Segunda", "Tercera", "Cuarta", "Quinta",
  "Sexta", "Séptima", "Octava", "Novena", "Décima",
  "Undécima", "Duodécima", "Decimotercera", "Decimocuarta", "Decimoquinta",
  "Decimosexta", "Decimoséptima", "Decimoctava", "Decimonovena", "Vigésima",
];

// Convierte el nombre tal como lo devuelve Blackboard (normalmente en
// MAYÚSCULAS) a formato Título, ej. "GIAN CARLO QUIROZ" -> "Gian Carlo Quiroz".
function formatearNombreDocente(nombre) {
  return nombre
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((palabra) => palabra.charAt(0).toUpperCase() + palabra.slice(1))
    .join(" ");
}

// Nombre para firmar los anuncios, tomado del docente detectado en el login
// de Blackboard (ver nombreDocenteActual); nunca un nombre fijo.
function nombreFirmaDocente() {
  return nombreDocenteActual ? formatearNombreDocente(nombreDocenteActual) : "el/la Docente";
}

function generarMensajeInicio(indice) {
  const ordinal = ORDINALES_SEMANA[indice];
  const introduccion =
    indice === 0
      ? "Damos inicio a nuestro proceso de aprendizaje, sentando las bases y los conceptos fundamentales que serán el punto de partida para todo lo que iremos construyendo en las próximas semanas."
      : `Continuamos avanzando en nuestro proceso de aprendizaje, fortaleciendo los conocimientos adquiridos en la ${ORDINALES_SEMANA[indice - 1].toLowerCase()} semana e incorporando nuevos conceptos que serán fundamentales para su formación.`;

  return `Tema: Inicio de la ${ordinal} Semana

¡Bienvenid@s a la ${ordinal.toLowerCase()} semana del curso! 👋✨
${introduccion} 📚💡 Cada sesión les permitirá desarrollar nuevas habilidades mediante la práctica y la resolución de ejercicios aplicados.

Los invito a seguir participando activamente, plantear sus dudas y mantener el entusiasmo por aprender. Con constancia y dedicación, cada semana será una oportunidad para seguir creciendo. ¡Vamos por más! 🚀

Saludos,
Profesor ${nombreFirmaDocente()}`;
}

function generarMensajeFin(indice) {
  const ordinal = ORDINALES_SEMANA[indice];

  return `Tema: Conclusiones de la ${ordinal} Semana

¡Felicitaciones por el trabajo realizado esta semana! 👏✨
Han continuado fortaleciendo sus conocimientos y desarrollando nuevas habilidades que les permitirán afrontar los siguientes temas con mayor seguridad. Cada ejercicio y actividad realizada representa un paso importante en su proceso de aprendizaje. 📖💪

Los animo a repasar lo trabajado durante la semana y a seguir practicando. La constancia es la clave para lograr excelentes resultados. ¡Nos vemos en la siguiente sesión con nuevos retos y aprendizajes! 🚀

Saludos,
Profesor ${nombreFirmaDocente()}`;
}

// Título corto del anuncio, según el formato pedido.
function tituloAnuncio(tipo, numeroSemana) {
  return tipo === "Inicio" ? `INICIO DE SEMANA ${numeroSemana} 🚀🌐` : `CIERRE DE SEMANA ${numeroSemana} ✅🎉`;
}

// Mensaje de la base (20 para inicio, 20 para fin), usado en orden según el
// número real de semana del curso; si el curso tiene más de 20 semanas, se
// vuelve a empezar desde la primera de la base. Se genera al vuelo (no se
// precalcula) porque incluye el nombre del docente, ya detectado en ese
// momento gracias al login previo.
function mensajeDeLaBase(tipo, numeroSemana) {
  const indice = (numeroSemana - 1) % ORDINALES_SEMANA.length;
  return tipo === "Inicio" ? generarMensajeInicio(indice) : generarMensajeFin(indice);
}

// Índice del día (lunes=0 ... domingo=6) de una fecha "YYYY-MM-DD", tratada
// como fecha local (no UTC) para que no se corra un día.
function indiceDiaSemana(fechaISO) {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const fecha = new Date(anio, mes - 1, dia);
  return (fecha.getDay() + 6) % 7;
}

function sumarDias(fechaISO, dias) {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const fecha = new Date(anio, mes - 1, dia);
  fecha.setDate(fecha.getDate() + dias);
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function minutosDesdeHora(horaHHMM) {
  const [horas, minutos] = horaHHMM.split(":").map(Number);
  return horas * 60 + minutos;
}

function horaDesdeMinutos(totalMinutos) {
  const minutosDia = 24 * 60;
  const total = ((totalMinutos % minutosDia) + minutosDia) % minutosDia;
  const horas = String(Math.floor(total / 60)).padStart(2, "0");
  const minutos = String(total % 60).padStart(2, "0");
  return `${horas}:${minutos}`;
}

// Arma una fila "Inicio" y una "Fin" por cada semana entre fecha_inicio_curso
// y fecha_fin_curso, usando los días/horas elegidos en el asistente.
//
// Por defecto, se omite cada anuncio individual cuya fecha ya pasó (no la
// semana completa): por ejemplo, si el "inicio de semana" ya pasó pero el
// "fin de semana" todavía no, se muestra solo el de fin. Se empieza a
// mostrar desde el próximo anuncio disponible (>= hoy).
//
// Esto se puede cambiar con una de dos casillas, mutuamente excluyentes:
// - "confirmar_fecha_pasada": no se omite nada, se muestran todas desde la
//   fecha real de inicio del curso.
// - "regularizar_fecha_manual" + "fecha_regularizacion_manual": en vez de
//   "hoy", se usa esa fecha elegida a mano como punto de corte.
function generarFilasAnuncios(configuracion) {
  const indiceInicio = DIAS_SEMANA.findIndex((dia) => dia.toLowerCase() === configuracion.dia_inicio_semana);
  const indiceFin = DIAS_SEMANA.findIndex((dia) => dia.toLowerCase() === configuracion.dia_fin_semana);
  const desfaseFin = indiceFin - indiceInicio;

  // Primera fecha en la que cae el día de "inicio de semana", a partir del
  // inicio real del curso (puede ser esa misma fecha, o unos días después).
  const desfaseHastaPrimerInicio = (indiceInicio - indiceDiaSemana(configuracion.fecha_inicio_curso) + 7) % 7;
  let fechaInicioSemana = sumarDias(configuracion.fecha_inicio_curso, desfaseHastaPrimerInicio);

  // Punto de corte: null significa "no omitir nada".
  const fechaCorte = configuracion.confirmar_fecha_pasada
    ? null
    : configuracion.regularizar_fecha_manual && configuracion.fecha_regularizacion_manual
      ? configuracion.fecha_regularizacion_manual
      : fechaHoyISO();

  const filas = [];
  let numeroSemana = 1;
  let nro = 1;

  while (fechaInicioSemana <= configuracion.fecha_fin_curso) {
    const fechaFinSemana = sumarDias(fechaInicioSemana, desfaseFin);

    if (fechaCorte === null || fechaInicioSemana >= fechaCorte) {
      filas.push({
        nro: nro++,
        semana: `Semana ${numeroSemana}`,
        tipo: "Inicio",
        titulo: tituloAnuncio("Inicio", numeroSemana),
        mensaje: mensajeDeLaBase("Inicio", numeroSemana),
        fecha: fechaInicioSemana,
        hora: configuracion.hora_inicio_semana,
      });
    }

    if (fechaCorte === null || fechaFinSemana >= fechaCorte) {
      filas.push({
        nro: nro++,
        semana: `Semana ${numeroSemana}`,
        tipo: "Fin",
        titulo: tituloAnuncio("Fin", numeroSemana),
        mensaje: mensajeDeLaBase("Fin", numeroSemana),
        fecha: fechaFinSemana,
        hora: configuracion.hora_fin_semana,
      });
    }

    numeroSemana += 1;
    fechaInicioSemana = sumarDias(fechaInicioSemana, 7);
  }

  return filas;
}

function crearCeldaEditable(valor, tipo) {
  const input = document.createElement("input");
  input.type = tipo;
  input.value = valor;
  input.className = "celda-editable";
  return input;
}

function crearAreaEditable(valor) {
  const area = document.createElement("textarea");
  area.value = valor;
  area.className = "celda-editable celda-editable-area";
  area.rows = 8;
  return area;
}

// Fila oculta por defecto, con el título y el mensaje completos (editables)
// de un anuncio. Se muestra/oculta al hacer clic en el botón ▶ de su fila
// principal, así la tabla se mantiene compacta pero el texto largo se puede
// leer y editar sin recortes.
function crearFilaDetalle(anuncio) {
  const fila = document.createElement("tr");
  fila.className = "fila-detalle oculto";

  const celda = document.createElement("td");
  celda.colSpan = 6;

  const contenedor = document.createElement("div");
  contenedor.className = "detalle-anuncio";

  const campoTitulo = document.createElement("label");
  campoTitulo.className = "detalle-campo";
  campoTitulo.append("Título", crearCeldaEditable(anuncio.titulo, "text"));

  const campoMensaje = document.createElement("label");
  campoMensaje.className = "detalle-campo";
  campoMensaje.append("Mensaje", crearAreaEditable(anuncio.mensaje));

  contenedor.append(campoTitulo, campoMensaje);
  celda.appendChild(contenedor);
  fila.appendChild(celda);

  return fila;
}

function abrirVistaAnuncios() {
  cuerpoTablaAnuncios.innerHTML = "";

  if (!configuracionAnunciosActual) {
    return;
  }

  // La fecha de inicio/fin del curso ya no vive en esta configuración: se
  // toma de "Cursos activos" (cursosFechas), la fuente única para ambas
  // herramientas.
  const fechasCurso = cursosFechas[configuracionAnunciosActual.curso_codigo];
  if (!fechasCurso) {
    return;
  }

  const filas = generarFilasAnuncios({ ...configuracionAnunciosActual, ...fechasCurso });

  if (filas.length === 0) {
    const fila = document.createElement("tr");
    const celda = document.createElement("td");
    celda.colSpan = 6;
    celda.textContent = "No hay semanas completas dentro del rango de fechas del curso.";
    fila.appendChild(celda);
    cuerpoTablaAnuncios.appendChild(fila);
    dialogoVerAnuncios.showModal();
    return;
  }

  for (const anuncio of filas) {
    const filaPrincipal = document.createElement("tr");
    filaPrincipal.className = "fila-anuncio";

    const celdaToggle = document.createElement("td");
    const botonToggle = document.createElement("button");
    botonToggle.type = "button";
    botonToggle.className = "boton-expandir";
    botonToggle.textContent = "▶";
    botonToggle.setAttribute("aria-label", "Ver título y mensaje completos");
    celdaToggle.appendChild(botonToggle);
    filaPrincipal.appendChild(celdaToggle);

    const columnas = [
      [anuncio.nro, "number"],
      [anuncio.semana, "text"],
      [anuncio.tipo, "text"],
      [anuncio.fecha, "date"],
      [anuncio.hora, "time"],
    ];

    for (const [valor, tipo] of columnas) {
      const celda = document.createElement("td");
      if (tipo === "date") {
        // Igual que los campos de fecha fuera de la tabla: un input oculto
        // con el valor real (ISO) y un botón visible que abre el
        // calendario propio, en vez de un <input type="date"> nativo.
        const campoOculto = document.createElement("input");
        campoOculto.type = "hidden";
        campoOculto.className = "celda-editable";
        campoOculto.value = valor;
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton-fecha";
        celda.append(campoOculto, boton);
        filaPrincipal.appendChild(celda);
        activarSelectorDeFecha(campoOculto, boton);
      } else {
        celda.appendChild(crearCeldaEditable(valor, tipo));
        filaPrincipal.appendChild(celda);
      }
    }

    const filaDetalle = crearFilaDetalle(anuncio);
    botonToggle.addEventListener("click", () => {
      const seVaAMostrar = filaDetalle.classList.contains("oculto");
      filaDetalle.classList.toggle("oculto");
      botonToggle.textContent = seVaAMostrar ? "▼" : "▶";
    });

    cuerpoTablaAnuncios.append(filaPrincipal, filaDetalle);
  }

  dialogoVerAnuncios.showModal();
}

botonVerAnuncios.addEventListener("click", abrirVistaAnuncios);
botonCerrarVerAnuncios.addEventListener("click", () => dialogoVerAnuncios.close());

// Lee la grilla de anuncios directamente del DOM (no de configuracionAnunciosActual),
// para respetar cualquier edición manual que haya hecho el docente. Cada fila
// principal (Nro/Semana/Tipo/Fecha/Hora) va seguida de su fila de detalle
// oculta (Título/Mensaje); se recorren de a pares. Devuelve también las
// celdas de título/mensaje, para poder sobrescribirlas al importar un CSV.
function leerFilasDesdeTabla() {
  const filasTabla = Array.from(cuerpoTablaAnuncios.children);
  const filas = [];

  for (let indice = 0; indice < filasTabla.length; indice += 2) {
    const filaPrincipal = filasTabla[indice];
    const filaDetalle = filasTabla[indice + 1];
    if (!filaPrincipal || !filaDetalle) continue;

    const inputsPrincipales = filaPrincipal.querySelectorAll("input");
    const camposDetalle = filaDetalle.querySelectorAll(".celda-editable");

    filas.push({
      semana: inputsPrincipales[1].value,
      tipo: inputsPrincipales[2].value,
      fecha: inputsPrincipales[3].value,
      hora: inputsPrincipales[4].value,
      titulo: camposDetalle[0].value,
      mensaje: camposDetalle[1].value,
      campoTitulo: camposDetalle[0],
      campoMensaje: camposDetalle[1],
    });
  }

  return filas;
}

// --- Exportar / Importar anuncios (CSV) ---
// Exporta solo semana, tipo, título y mensaje (lo único que un docente
// necesita redactar aparte); fecha y hora quedan definidas por el asistente
// y no se tocan al importar. Al importar, cada fila del CSV se encaja en la
// grilla actual por semana + tipo, sin depender del orden de las filas.

const botonExportarAnuncios = document.getElementById("boton-exportar-anuncios");
const botonImportarAnuncios = document.getElementById("boton-importar-anuncios");
const campoImportarAnuncios = document.getElementById("campo-importar-anuncios");

// Encierra el valor entre comillas solo si lo necesita (contiene coma,
// comillas o salto de línea), duplicando las comillas internas, siguiendo
// el formato CSV estándar (RFC 4180) para que Excel lo abra sin problemas.
function csvEscape(valor) {
  const texto = String(valor ?? "");
  if (/[",\r\n]/.test(texto)) {
    return '"' + texto.replace(/"/g, '""') + '"';
  }
  return texto;
}

// Parser CSV manual (sin librerías): entiende comillas, comas y saltos de
// línea dentro de campos entre comillas, que es justo lo que necesita el
// mensaje de un anuncio (varios párrafos).
function parsearCSV(texto) {
  const filas = [];
  let fila = [];
  let campo = "";
  let dentroDeComillas = false;
  let indice = 0;

  while (indice < texto.length) {
    const caracter = texto[indice];

    if (dentroDeComillas) {
      if (caracter === '"') {
        if (texto[indice + 1] === '"') {
          campo += '"';
          indice += 2;
          continue;
        }
        dentroDeComillas = false;
        indice += 1;
        continue;
      }
      campo += caracter;
      indice += 1;
      continue;
    }

    if (caracter === '"') {
      dentroDeComillas = true;
      indice += 1;
    } else if (caracter === ",") {
      fila.push(campo);
      campo = "";
      indice += 1;
    } else if (caracter === "\r") {
      indice += 1;
    } else if (caracter === "\n") {
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
      indice += 1;
    } else {
      campo += caracter;
      indice += 1;
    }
  }

  if (campo !== "" || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }

  return filas;
}

// Convierte las filas crudas del CSV (con su fila de encabezado) en objetos
// {semana, tipo, titulo, mensaje}, buscando las columnas por nombre en vez
// de asumir un orden fijo, por si el docente reordena columnas en Excel.
function filasCSVaObjetos(filasCrudas) {
  if (filasCrudas.length === 0) {
    return [];
  }

  const encabezado = filasCrudas[0].map((valor) => valor.trim().toLowerCase());
  const indiceSemana = encabezado.indexOf("semana");
  const indiceTipo = encabezado.indexOf("tipo");
  const indiceTitulo = encabezado.indexOf("titulo");
  const indiceMensaje = encabezado.indexOf("mensaje");

  const objetos = [];
  for (let i = 1; i < filasCrudas.length; i++) {
    const fila = filasCrudas[i];
    if (fila.length === 1 && fila[0].trim() === "") continue; // línea vacía al final

    objetos.push({
      semana: indiceSemana >= 0 ? fila[indiceSemana] || "" : "",
      tipo: indiceTipo >= 0 ? fila[indiceTipo] || "" : "",
      titulo: indiceTitulo >= 0 ? fila[indiceTitulo] || "" : "",
      mensaje: indiceMensaje >= 0 ? fila[indiceMensaje] || "" : "",
    });
  }
  return objetos;
}

function descargarArchivo(contenido, nombreArchivo, tipoMime) {
  const blob = new Blob([contenido], { type: tipoMime });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}

function exportarAnuncios() {
  const filas = leerFilasDesdeTabla();
  if (filas.length === 0) {
    mostrarResultadoBlackboard("Nada que exportar", "Primero genera la vista de anuncios.");
    return;
  }

  const lineas = [["semana", "tipo", "titulo", "mensaje"].map(csvEscape).join(",")];
  for (const fila of filas) {
    lineas.push([fila.semana, fila.tipo, fila.titulo, fila.mensaje].map(csvEscape).join(","));
  }

  // El BOM al inicio hace que Excel detecte UTF-8 automáticamente; sin él,
  // las tildes y emojis del mensaje se ven mal al abrir el CSV en Excel.
  const contenido = "﻿" + lineas.join("\r\n");
  const codigoCurso = configuracionAnunciosActual ? configuracionAnunciosActual.curso_codigo : "curso";
  descargarArchivo(contenido, `anuncios_${codigoCurso}.csv`, "text/csv;charset=utf-8");
}

function normalizarClave(valor) {
  return String(valor || "").trim().toLowerCase();
}

function importarAnunciosDesdeCSV(texto) {
  const filasTabla = leerFilasDesdeTabla();
  if (filasTabla.length === 0) {
    mostrarResultadoBlackboard("Nada que importar", "Primero genera la vista de anuncios.");
    return;
  }

  const filasCSV = filasCSVaObjetos(parsearCSV(texto));
  if (filasCSV.length === 0) {
    mostrarResultadoBlackboard("Archivo vacío", "El archivo no tiene filas para importar.");
    return;
  }

  let aplicadas = 0;
  const sinCoincidencia = [];

  for (const filaCSV of filasCSV) {
    const clave = `${normalizarClave(filaCSV.semana)}|${normalizarClave(filaCSV.tipo)}`;
    const filaEncontrada = filasTabla.find(
      (fila) => `${normalizarClave(fila.semana)}|${normalizarClave(fila.tipo)}` === clave
    );
    if (!filaEncontrada) {
      sinCoincidencia.push(`${filaCSV.semana} - ${filaCSV.tipo}`);
      continue;
    }
    filaEncontrada.campoTitulo.value = filaCSV.titulo;
    filaEncontrada.campoMensaje.value = filaCSV.mensaje;
    aplicadas += 1;
  }

  let mensaje = `Se completaron ${aplicadas} de ${filasCSV.length} fila(s) del archivo.`;
  if (sinCoincidencia.length > 0) {
    mensaje += ` Sin coincidencia de semana/tipo en la grilla actual: ${sinCoincidencia.join(", ")}.`;
  }
  mostrarResultadoBlackboard("Importación completada", mensaje);
}

botonExportarAnuncios.addEventListener("click", exportarAnuncios);
botonImportarAnuncios.addEventListener("click", () => campoImportarAnuncios.click());
campoImportarAnuncios.addEventListener("change", async () => {
  const archivo = campoImportarAnuncios.files[0];
  campoImportarAnuncios.value = ""; // permite elegir el mismo archivo otra vez más adelante
  if (!archivo) {
    return;
  }
  const texto = await archivo.text();
  importarAnunciosDesdeCSV(texto);
});

// --- Generar en Blackboard ---
// Toma exactamente lo que se ve en la grilla (con cualquier edición manual
// del docente) y crea cada fila como un anuncio real en Blackboard, usando
// el panel "Crear anuncio" del curso. Los avisos y la confirmación usan
// diálogos propios (mismo estilo que "Guardado correctamente"), no los
// popups nativos del navegador (alert/confirm).

const dialogoConfirmarBlackboard = document.getElementById("dialogo-confirmar-blackboard");
const mensajeConfirmarBlackboard = document.getElementById("mensaje-confirmar-blackboard");
const botonConfirmarGenerarBlackboard = document.getElementById("boton-confirmar-generar-blackboard");
const botonCancelarGenerarBlackboard = document.getElementById("boton-cancelar-generar-blackboard");

const dialogoResultadoBlackboard = document.getElementById("dialogo-resultado-blackboard");
const tituloResultadoBlackboard = document.getElementById("titulo-resultado-blackboard");
const mensajeResultadoBlackboard = document.getElementById("mensaje-resultado-blackboard");
const botonCerrarResultadoBlackboard = document.getElementById("boton-cerrar-resultado-blackboard");
const cargandoGenerarAnuncios = document.getElementById("cargando-generar-anuncios");
const textoCargandoGenerarAnuncios = document.getElementById("texto-cargando-generar-anuncios");

function mostrarResultadoBlackboard(titulo, mensaje) {
  tituloResultadoBlackboard.textContent = titulo;
  mensajeResultadoBlackboard.textContent = mensaje;
  dialogoResultadoBlackboard.showModal();
}

botonCerrarResultadoBlackboard.addEventListener("click", () => dialogoResultadoBlackboard.close());

// Con el total ya conocido (cuántos anuncios/sesiones se van a procesar) se
// puede mostrar "N de M (X%)"; sin total (el barrido de "eliminar sesiones
// no iniciadas" no sabe de antemano cuántas va a encontrar) se muestra solo
// un contador. Devuelve null si todavía no hay ningún avance que mostrar,
// para dejar el texto inicial ("Publicando...") tal como está.
function formatearProgresoTarea(estado) {
  if (estado.total) {
    const porcentaje = Math.min(100, Math.round((estado.procesados / estado.total) * 100));
    return `Procesando ${estado.procesados} de ${estado.total} (${porcentaje}%)...`;
  }
  if (estado.procesados > 0) {
    return `Procesando... (${estado.procesados} hasta el momento)`;
  }
  return null;
}

// Acciones que de verdad hacen algo en Blackboard (crear/eliminar anuncios
// o sesiones) corren en un hilo aparte del lado del servidor, en vez de
// bloquear la petición HTTP mientras Playwright hace su trabajo (podía
// tardar varios minutos sin ninguna señal de progreso). Este helper arranca
// esa tarea y sondea su estado cada segundo, mostrando una rueda de carga
// con el avance real (ver formatearProgresoTarea), hasta que el servidor
// la marca como terminada.
function ejecutarTareaDeFondo(urlIniciar, urlEstado, cuerpo, elementoCargando, elementoTexto) {
  return new Promise((resolve, reject) => {
    fetch(urlIniciar, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo || {}),
    })
      .then(async (respuesta) => {
        if (!respuesta.ok) {
          const datos = await respuesta.json();
          throw new Error(datos.error || "No se pudo iniciar la tarea.");
        }
        if (elementoCargando) {
          elementoCargando.classList.remove("oculto");
        }
        const intervalo = setInterval(async () => {
          const respuestaEstado = await fetch(urlEstado);
          const estado = await respuestaEstado.json();

          if (elementoTexto) {
            const progreso = formatearProgresoTarea(estado);
            if (progreso) {
              elementoTexto.textContent = progreso;
            }
          }

          if (estado.fase !== "terminado") {
            return;
          }
          clearInterval(intervalo);
          if (elementoCargando) {
            elementoCargando.classList.add("oculto");
          }
          if (estado.error) {
            reject(new Error(estado.error));
          } else {
            resolve(estado.resultado);
          }
        }, 1000);
      })
      .catch((error) => {
        if (elementoCargando) {
          elementoCargando.classList.add("oculto");
        }
        reject(error);
      });
  });
}

// Envuelve el diálogo de confirmación en una promesa, para poder usarlo con
// await igual que se usaba confirm() antes.
function confirmarGenerarEnBlackboard(mensaje) {
  return new Promise((resolve) => {
    mensajeConfirmarBlackboard.textContent = mensaje;

    function aceptar() {
      limpiar();
      dialogoConfirmarBlackboard.close();
      resolve(true);
    }
    function cancelar() {
      limpiar();
      dialogoConfirmarBlackboard.close();
      resolve(false);
    }
    function limpiar() {
      botonConfirmarGenerarBlackboard.removeEventListener("click", aceptar);
      botonCancelarGenerarBlackboard.removeEventListener("click", cancelar);
    }

    botonConfirmarGenerarBlackboard.addEventListener("click", aceptar);
    botonCancelarGenerarBlackboard.addEventListener("click", cancelar);
    dialogoConfirmarBlackboard.showModal();
  });
}

async function generarEnBlackboard() {
  const filasTabla = leerFilasDesdeTabla();
  if (filasTabla.length === 0) {
    mostrarResultadoBlackboard("Falta un paso", "Primero genera la vista de anuncios.");
    return;
  }

  const codigoCurso = configuracionAnunciosActual && configuracionAnunciosActual.curso_codigo;
  const cursoInfo = cursosObtenidos.find((curso) => curso.codigo === codigoCurso);
  if (!cursoInfo || !cursoInfo.id) {
    mostrarResultadoBlackboard(
      "No se pudo identificar el curso",
      'Vuelve a hacer clic en "Obtener Cursos Activos" para actualizar la lista de cursos, y luego intenta de nuevo.'
    );
    return;
  }

  const anuncios = filasTabla.map(({ tipo, titulo, mensaje, fecha, hora }) => ({ tipo, titulo, mensaje, fecha, hora }));
  const eliminarExistentes = Boolean(
    configuracionAnunciosActual && configuracionAnunciosActual.eliminar_anuncios_existentes
  );

  const avisoEliminar = eliminarExistentes
    ? " ⚠️ Antes de crearlos, se eliminarán TODOS los anuncios que ya existan en ese curso (marcaste esa casilla al guardar la configuración)."
    : "";
  const confirmado = await confirmarGenerarEnBlackboard(
    `Esto creará ${anuncios.length} anuncio(s) reales en Blackboard, en el curso "${cursoInfo.nombre}".${avisoEliminar} ¿Deseas continuar?`
  );
  if (!confirmado) {
    return;
  }

  botonGenerarEnBlackboard.disabled = true;
  const textoOriginal = botonGenerarEnBlackboard.textContent;
  botonGenerarEnBlackboard.textContent = "Generando...";

  try {
    const resultado = await ejecutarTareaDeFondo(
      "/api/anuncios-semanales/generar-en-blackboard",
      "/api/anuncios-semanales/generar-en-blackboard/estado",
      { id_curso: cursoInfo.id, anuncios, eliminar_anuncios_existentes: eliminarExistentes },
      cargandoGenerarAnuncios,
      textoCargandoGenerarAnuncios
    );

    if (resultado.estado === "error") {
      mostrarResultadoBlackboard(
        "No se pudo generar",
        resultado.error || "No se pudo generar los anuncios en Blackboard."
      );
      return;
    }

    let mensajeResultado = `Se publicaron ${resultado.publicados} de ${anuncios.length} anuncio(s) en Blackboard.`;
    if (resultado.fallidos && resultado.fallidos.length > 0) {
      mensajeResultado += ` No se pudieron publicar: ${resultado.fallidos.join(", ")}.`;
    }
    mostrarResultadoBlackboard(resultado.fallidos && resultado.fallidos.length > 0 ? "Generado con avisos" : "Listo", mensajeResultado);
  } catch (error) {
    mostrarResultadoBlackboard("No se pudo generar", error.message);
  } finally {
    botonGenerarEnBlackboard.disabled = false;
    botonGenerarEnBlackboard.textContent = textoOriginal;
  }
}

botonGenerarEnBlackboard.addEventListener("click", generarEnBlackboard);

// --- Cursos activos ---

const tarjetaCursos = document.getElementById("tarjeta-cursos");
const contadorCursos = document.getElementById("contador-cursos");
const fechaObtencionCursos = document.getElementById("fecha-obtencion-cursos");
const cargandoCursos = document.getElementById("cargando-cursos");
const listaCursos = document.getElementById("lista-cursos");

let intervaloConsultaCursos = null;

// Convierte el "obtenido_en" que devuelve el servidor (ISO local, sin zona
// horaria, ej. "2026-07-29T14:32:05") a un texto legible. Si no hay fecha
// (por ejemplo, una lista guardada por una versión anterior del programa),
// no se muestra nada.
function formatearFechaObtencionCursos(iso) {
  if (!iso) {
    return "";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "";
  }
  const dia = String(fecha.getDate()).padStart(2, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const anio = fecha.getFullYear();
  const horas = String(fecha.getHours()).padStart(2, "0");
  const minutos = String(fecha.getMinutes()).padStart(2, "0");
  return `Obtenidos el ${dia}/${mes}/${anio} a las ${horas}:${minutos}`;
}

const dialogoConfirmarCursos = document.getElementById("dialogo-confirmar-cursos");
const botonConfirmarObtenerCursos = document.getElementById("boton-confirmar-obtener-cursos");
const botonCancelarObtenerCursos = document.getElementById("boton-cancelar-obtener-cursos");

// Envuelve el diálogo de confirmación en una promesa, igual que
// confirmarGenerarEnBlackboard, para poder usarlo con await.
function confirmarObtenerCursos() {
  return new Promise((resolve) => {
    function aceptar() {
      limpiar();
      dialogoConfirmarCursos.close();
      resolve(true);
    }
    function cancelar() {
      limpiar();
      dialogoConfirmarCursos.close();
      resolve(false);
    }
    function limpiar() {
      botonConfirmarObtenerCursos.removeEventListener("click", aceptar);
      botonCancelarObtenerCursos.removeEventListener("click", cancelar);
    }

    botonConfirmarObtenerCursos.addEventListener("click", aceptar);
    botonCancelarObtenerCursos.addEventListener("click", cancelar);
    dialogoConfirmarCursos.showModal();
  });
}

async function iniciarObtenerCursos() {
  const confirmado = await confirmarObtenerCursos();
  if (!confirmado) {
    return;
  }

  veniaDeBuscarCursos = true;
  botonObtenerCursos.disabled = true;
  estadoCursosEl.textContent = "Buscando...";
  contadorCursos.textContent = "";
  tarjetaCursos.classList.remove("oculto");
  cargandoCursos.classList.remove("oculto");
  listaCursos.innerHTML = "";

  const respuesta = await fetch("/api/cursos/obtener", { method: "POST" });
  if (!respuesta.ok) {
    const datos = await respuesta.json();
    alert(datos.error || "No se pudo iniciar la búsqueda de cursos.");
    botonObtenerCursos.disabled = false;
    cargandoCursos.classList.add("oculto");
    return;
  }

  intervaloConsultaCursos = setInterval(consultarEstadoCursos, 1000);
}

async function consultarEstadoCursos() {
  const respuesta = await fetch("/api/cursos/estado");
  const estado = await respuesta.json();

  if (estado.fase !== "terminado") {
    return;
  }

  // Se llega aquí también al cargar la página, si ya había una lista de
  // cursos guardada de una búsqueda anterior (ver _restaurar_cursos_guardados
  // en servidor.py): hay que mostrar la tarjeta aunque no se haya hecho
  // clic en "Obtener" en esta sesión del navegador.
  tarjetaCursos.classList.remove("oculto");

  clearInterval(intervaloConsultaCursos);
  cargandoCursos.classList.add("oculto");
  botonObtenerCursos.disabled = false;

  if (estado.resultado !== "ok") {
    estadoCursosEl.textContent = "No se pudo obtener";
    contadorCursos.textContent = "";
    fechaObtencionCursos.textContent = "";
    listaCursos.innerHTML = "";
    const item = document.createElement("li");
    item.className = "mensaje-cursos";
    item.textContent = "Ocurrió un problema. Revisa 'Ver detalles técnicos' en la sección de login.";
    listaCursos.appendChild(item);
    return;
  }

  todosLosCursos = estado.cursos;
  fechaObtencionCursosActual = estado.obtenido_en;
  await cargarCursosFechas();
  await cargarCursosSesiones();
  await cargarGruposElegidos();

  // Tras una búsqueda nueva se pregunta con qué grupos trabajar (puede
  // haber grupos que antes no existían); al restaurar la lista guardada al
  // abrir el panel no se pregunta nada y se usa lo ya elegido.
  if (veniaDeBuscarCursos) {
    veniaDeBuscarCursos = false;
    abrirDialogoGruposCursos();
    return;
  }

  aplicarGruposYRenderizarCursos();
}

// Lista completa tal como vino de Blackboard (todos los grupos). De aquí
// sale 'cursosObtenidos', que es la parte que el docente eligió usar.
let todosLosCursos = [];
let fechaObtencionCursosActual = null;
// null = el docente todavía no eligió grupos.
let gruposElegidos = null;
// Se pone en true al lanzar una búsqueda nueva, para saber si hay que
// volver a preguntar por los grupos cuando termine.
let veniaDeBuscarCursos = false;

async function cargarGruposElegidos() {
  try {
    const respuesta = await fetch("/api/cursos/grupos");
    const datos = await respuesta.json();
    gruposElegidos = datos.grupos;
  } catch (error) {
    gruposElegidos = null;
  }
}

function gruposDisponibles() {
  // Sin ordenar: se respeta el orden en que Blackboard muestra los grupos
  // (el período más reciente primero, "Otros" al final).
  const grupos = [];
  for (const curso of todosLosCursos) {
    if (!grupos.includes(curso.grupo)) {
      grupos.push(curso.grupo);
    }
  }
  return grupos;
}

function cursosDeLosGruposElegidos() {
  if (gruposElegidos === null) {
    return todosLosCursos;
  }
  return todosLosCursos.filter((curso) => gruposElegidos.includes(curso.grupo));
}

function aplicarGruposYRenderizarCursos() {
  cursosObtenidos = cursosDeLosGruposElegidos();
  actualizarBloqueoPlantilla();
  actualizarBloqueoSesionesDictado();
  actualizarBloqueoNotas();

  const total = todosLosCursos.length;
  const mostrados = cursosObtenidos.length;
  estadoCursosEl.textContent =
    mostrados === total
      ? mostrados + " curso(s) encontrado(s)"
      : mostrados + " de " + total + " curso(s)";
  contadorCursos.textContent = mostrados + " curso(s)";
  fechaObtencionCursos.textContent = formatearFechaObtencionCursos(fechaObtencionCursosActual);

  listaCursos.innerHTML = "";
  if (cursosObtenidos.length === 0) {
    const item = document.createElement("li");
    item.className = "mensaje-cursos";
    item.textContent =
      total === 0
        ? "No se encontraron cursos activos."
        : 'Ningún curso en los grupos elegidos. Usa "Obtener" para elegir otros grupos.';
    listaCursos.appendChild(item);
    return;
  }

  elementosTarjetasCursos = {};

  for (const curso of cursosObtenidos) {
    const item = document.createElement("li");

    const codigo = document.createElement("span");
    codigo.className = "codigo-curso";
    codigo.textContent = curso.codigo;

    const nombre = document.createElement("span");
    nombre.className = "nombre-curso";
    nombre.textContent = curso.nombre;

    const fechas = document.createElement("span");
    fechas.className = "fechas-curso";

    const botonFechas = document.createElement("button");
    botonFechas.type = "button";
    botonFechas.className = "boton-accion-curso";
    botonFechas.addEventListener("click", () => abrirModalFechasCurso(curso, fechas, botonFechas));

    const horario = document.createElement("span");
    horario.className = "horario-curso";

    const botonHorario = document.createElement("button");
    botonHorario.type = "button";
    botonHorario.className = "boton-accion-curso";
    botonHorario.addEventListener("click", () => abrirAsistenteSesiones(curso.codigo));

    elementosTarjetasCursos[curso.codigo] = { fechas, botonFechas, horario, botonHorario };

    actualizarFechasEnTarjeta(curso.codigo, fechas, botonFechas);
    actualizarHorarioEnTarjeta(curso.codigo, horario, botonHorario);

    item.append(codigo, nombre, fechas, botonFechas, horario, botonHorario);
    listaCursos.appendChild(item);
  }
}

botonObtenerCursos.addEventListener("click", iniciarObtenerCursos);

// --- Elegir con qué grupos (períodos) de cursos trabajar ---
// Blackboard agrupa los cursos por período y deja al final un grupo
// "Otros" con lo que no es dictado (Biblioteca Virtual, capacitaciones
// internas, etc.). Se pregunta una sola vez por búsqueda: la lista
// completa ya vino en esa misma consulta, así que elegir grupos no vuelve
// a abrir el navegador.

const dialogoGruposCursos = document.getElementById("dialogo-grupos-cursos");
const listaGruposCursos = document.getElementById("lista-grupos-cursos");
const botonAceptarGruposCursos = document.getElementById("boton-aceptar-grupos-cursos");
const botonCancelarGruposCursos = document.getElementById("boton-cancelar-grupos-cursos");

const GRUPO_OTROS = "Otros";

function gruposMarcadosPorDefecto(grupos) {
  // La primera vez se proponen todos menos "Otros", que casi nunca son
  // cursos que el docente dicte.
  if (gruposElegidos !== null) {
    return grupos.filter((grupo) => gruposElegidos.includes(grupo));
  }
  return grupos.filter((grupo) => grupo !== GRUPO_OTROS);
}

function abrirDialogoGruposCursos() {
  const grupos = gruposDisponibles();
  const marcados = gruposMarcadosPorDefecto(grupos);

  listaGruposCursos.innerHTML = "";
  for (const grupo of grupos) {
    const cuantos = todosLosCursos.filter((curso) => curso.grupo === grupo).length;

    const item = document.createElement("li");
    const etiqueta = document.createElement("label");
    etiqueta.className = "campo-casilla";

    const casilla = document.createElement("input");
    casilla.type = "checkbox";
    casilla.value = grupo;
    casilla.checked = marcados.includes(grupo);

    const texto = document.createElement("span");
    texto.innerHTML = `<strong></strong> <span class="conteo-grupo"></span>`;
    texto.querySelector("strong").textContent = grupo;
    texto.querySelector(".conteo-grupo").textContent = `${cuantos} curso(s)`;

    etiqueta.append(casilla, texto);
    item.appendChild(etiqueta);
    listaGruposCursos.appendChild(item);
  }

  dialogoGruposCursos.showModal();
}

async function aceptarGruposCursos() {
  const elegidos = Array.from(
    listaGruposCursos.querySelectorAll("input[type=checkbox]")
  )
    .filter((casilla) => casilla.checked)
    .map((casilla) => casilla.value);

  gruposElegidos = elegidos;
  botonAceptarGruposCursos.disabled = true;
  try {
    await fetch("/api/cursos/grupos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grupos: elegidos }),
    });
  } finally {
    botonAceptarGruposCursos.disabled = false;
  }

  dialogoGruposCursos.close();
  aplicarGruposYRenderizarCursos();
}

botonAceptarGruposCursos.addEventListener("click", aceptarGruposCursos);
botonCancelarGruposCursos.addEventListener("click", () => {
  // Cancelar deja la elección anterior tal cual (o todos, si nunca eligió)
  // en vez de dejar el panel sin cursos.
  dialogoGruposCursos.close();
  aplicarGruposYRenderizarCursos();
});

// --- Fechas de curso ---
// Cada tarjeta de curso tiene un botón para configurar su fecha de inicio y
// fin. Esa es ahora la única fuente de esas fechas: "Generar Anuncios
// Semanales" y "Generar Sesiones Dictado" las leen de aquí (cursosFechas) en
// vez de pedirlas otra vez en sus propios formularios.

const dialogoFechasCurso = document.getElementById("dialogo-fechas-curso");
const nombreCursoFechas = document.getElementById("nombre-curso-fechas");
const campoFechaInicioCurso = document.getElementById("campo-fecha-inicio-curso");
const campoFechaFinCurso = document.getElementById("campo-fecha-fin-curso");
const mensajeFechasCurso = document.getElementById("mensaje-fechas-curso");
const botonGuardarFechasCurso = document.getElementById("boton-guardar-fechas-curso");
const botonCancelarFechasCurso = document.getElementById("boton-cancelar-fechas-curso");

// Curso y elementos de su tarjeta que se están editando en el modal
// actualmente abierto, para poder actualizar esa misma tarjeta al guardar.
let cursoFechasActual = null;

// Elementos (fechas/horario, y sus botones) de cada tarjeta de curso
// actualmente renderizada, por código de curso. Se repuebla cada vez que se
// vuelve a dibujar la lista de "Cursos activos" (ver consultarEstadoCursos).
// Sirve para poder actualizar la tarjeta correcta después de guardar,
// incluso cuando el asistente se abrió desde el botón "Generar Sesiones
// Dictado" de la lista de Herramientas y no desde la propia tarjeta.
let elementosTarjetasCursos = {};

function formatearFechaCorta(iso) {
  if (!iso) {
    return "";
  }
  const [anio, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${anio}`;
}

function actualizarFechasEnTarjeta(codigoCurso, fechasEl, botonEl) {
  const fechas = cursosFechas[codigoCurso];
  if (fechas) {
    fechasEl.textContent = `Del ${formatearFechaCorta(fechas.fecha_inicio_curso)} al ${formatearFechaCorta(fechas.fecha_fin_curso)}`;
    fechasEl.classList.remove("sin-configurar");
    botonEl.textContent = "Editar fechas";
  } else {
    fechasEl.textContent = "Sin fechas configuradas";
    fechasEl.classList.add("sin-configurar");
    botonEl.textContent = "Configurar fechas";
  }
}

function actualizarHorarioEnTarjeta(codigoCurso, horarioEl, botonEl) {
  const configurado = Boolean(cursosSesiones[codigoCurso]);
  const tieneFechas = Boolean(cursosFechas[codigoCurso]);

  horarioEl.textContent = configurado ? "Horario de dictado configurado" : "Sin horario de dictado";
  horarioEl.classList.toggle("sin-configurar", !configurado);

  botonEl.textContent = configurado ? "Editar horario de dictado" : "Agregar horario de dictado";
  botonEl.disabled = !tieneFechas;
  botonEl.title = tieneFechas ? "" : "Primero configura la fecha de inicio y fin de este curso.";
}

function abrirModalFechasCurso(curso, fechasEl, botonEl) {
  cursoFechasActual = { curso, fechasEl, botonEl };
  const fechas = cursosFechas[curso.codigo];
  nombreCursoFechas.textContent = curso.nombre;
  establecerFecha("campo-fecha-inicio-curso", fechas ? fechas.fecha_inicio_curso : "");
  establecerFecha("campo-fecha-fin-curso", fechas ? fechas.fecha_fin_curso : "");
  mensajeFechasCurso.textContent = "";
  dialogoFechasCurso.showModal();
}

async function guardarFechasCurso() {
  if (!cursoFechasActual) {
    return;
  }

  const datos = {
    curso_codigo: cursoFechasActual.curso.codigo,
    fecha_inicio_curso: campoFechaInicioCurso.value,
    fecha_fin_curso: campoFechaFinCurso.value,
  };

  if (!datos.fecha_inicio_curso || !datos.fecha_fin_curso) {
    mensajeFechasCurso.textContent = "Completa ambas fechas.";
    return;
  }

  if (datos.fecha_inicio_curso >= datos.fecha_fin_curso) {
    mensajeFechasCurso.textContent = "La fecha de inicio debe ser anterior a la fecha de fin.";
    return;
  }

  botonGuardarFechasCurso.disabled = true;
  const respuesta = await fetch("/api/cursos/fechas/guardar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const resultado = await respuesta.json();
  botonGuardarFechasCurso.disabled = false;

  if (resultado.estado !== "ok") {
    mensajeFechasCurso.textContent = resultado.error || "No se pudo guardar la fecha del curso.";
    return;
  }

  cursosFechas[datos.curso_codigo] = {
    fecha_inicio_curso: datos.fecha_inicio_curso,
    fecha_fin_curso: datos.fecha_fin_curso,
  };
  actualizarFechasEnTarjeta(datos.curso_codigo, cursoFechasActual.fechasEl, cursoFechasActual.botonEl);
  // Configurar las fechas puede ser justo lo que faltaba para habilitar el
  // botón de horario de dictado de esta misma tarjeta.
  const elementos = elementosTarjetasCursos[datos.curso_codigo];
  if (elementos) {
    actualizarHorarioEnTarjeta(datos.curso_codigo, elementos.horario, elementos.botonHorario);
  }
  actualizarBloqueoPlantilla();
  actualizarBloqueoSesionesDictado();
  dialogoFechasCurso.close();
}

botonGuardarFechasCurso.addEventListener("click", guardarFechasCurso);
botonCancelarFechasCurso.addEventListener("click", () => dialogoFechasCurso.close());

// --- Generar Sesiones Dictado ---
// Mismo patrón que "Generar Anuncios Semanales": un asistente que guarda
// la configuración por curso, y un botón "Ver Sesiones" que solo se
// habilita después de guardar y que genera la grilla real, desde la fecha
// de inicio del curso hasta su fecha de fin.

const dialogoSesiones = document.getElementById("dialogo-sesiones-dictado");
const campoCursoSesiones = document.getElementById("campo-curso-sesiones");
const tablaHorarioSemanal = document.getElementById("tabla-horario-semanal");
const mensajeAsistenteSesiones = document.getElementById("mensaje-asistente-sesiones");
const botonGuardarSesiones = document.getElementById("boton-guardar-sesiones-dictado");
const botonVerSesiones = document.getElementById("boton-ver-sesiones-dictado");
const botonCancelarSesiones = document.getElementById("boton-cancelar-sesiones-dictado");

const dialogoGuardadoSesionesOk = document.getElementById("dialogo-guardado-sesiones-ok");
const botonCerrarGuardadoSesionesOk = document.getElementById("boton-cerrar-guardado-sesiones-ok");

const dialogoVerSesiones = document.getElementById("dialogo-ver-sesiones");
const cuerpoTablaSesiones = document.getElementById("cuerpo-tabla-sesiones");
const botonGenerarSesionesEnBlackboard = document.getElementById("boton-generar-sesiones-en-blackboard");
const botonEliminarSesionesNoIniciadas = document.getElementById("boton-eliminar-sesiones-no-iniciadas");
const cargandoSesionesBlackboard = document.getElementById("cargando-sesiones-blackboard");
const textoCargandoSesionesBlackboard = document.getElementById("texto-cargando-sesiones-blackboard");
const botonAbrirFeriados = document.getElementById("boton-abrir-feriados");
const botonAbrirFeriadosTool = document.getElementById("boton-abrir-feriados-tool");
const botonCerrarVerSesiones = document.getElementById("boton-cerrar-ver-sesiones");

const dialogoConfirmarEliminarSesiones = document.getElementById("dialogo-confirmar-eliminar-sesiones");
const mensajeConfirmarEliminarSesiones = document.getElementById("mensaje-confirmar-eliminar-sesiones");
const botonConfirmarEliminarSesiones = document.getElementById("boton-confirmar-eliminar-sesiones");
const botonCancelarEliminarSesiones = document.getElementById("boton-cancelar-eliminar-sesiones");

const dialogoReprogramarSesion = document.getElementById("dialogo-reprogramar-sesion");
const nombreSesionReprogramar = document.getElementById("nombre-sesion-reprogramar");
const campoFechaReprogramada = document.getElementById("campo-fecha-reprogramada");
const campoHoraInicioReprogramada = document.getElementById("campo-hora-inicio-reprogramada");
const campoHoraFinReprogramada = document.getElementById("campo-hora-fin-reprogramada");
const campoDetalleReprogramada = document.getElementById("campo-detalle-reprogramada");
const mensajeReprogramarSesion = document.getElementById("mensaje-reprogramar-sesion");
const botonGuardarReprogramarSesion = document.getElementById("boton-guardar-reprogramar-sesion");
const botonCancelarReprogramarSesion = document.getElementById("boton-cancelar-reprogramar-sesion");

const dialogoDetalleSesion = document.getElementById("dialogo-detalle-sesion");
const nombreSesionDetalle = document.getElementById("nombre-sesion-detalle");
const detalleFechaOriginal = document.getElementById("detalle-fecha-original");
const detalleHoraOriginal = document.getElementById("detalle-hora-original");
const detalleMotivoCambioFila = document.getElementById("detalle-motivo-cambio-fila");
const detalleMotivoCambio = document.getElementById("detalle-motivo-cambio");
const botonCerrarDetalleSesion = document.getElementById("boton-cerrar-detalle-sesion");

const dialogoFeriados = document.getElementById("dialogo-feriados");
const listaFeriados = document.getElementById("lista-feriados");
const campoNuevoFeriado = document.getElementById("campo-nuevo-feriado");
const campoMotivoNuevoFeriado = document.getElementById("campo-motivo-nuevo-feriado");
const botonAgregarFeriado = document.getElementById("boton-agregar-feriado");
const mensajeFeriados = document.getElementById("mensaje-feriados");
const botonCerrarFeriados = document.getElementById("boton-cerrar-feriados");

// Configuración de sesiones ya guardada con éxito en el asistente; "Ver
// Sesiones" solo se habilita después de guardar.
let configuracionSesionesActual = null;

// Sesiones "base" (fecha/hora originales, sin reprogramaciones) del curso
// que se está viendo en "Ver Sesiones", calculadas al abrir el modal.
let filasBaseSesionesActuales = [];

// Reprogramaciones puntuales del curso que se está viendo, como
// {fecha_original: {fecha_nueva, hora_inicio, hora_fin, detalle}}.
let reprogramacionesCurso = {};

// Sesión (ya con la reprogramación aplicada) sobre la que se hizo clic en
// "Cambiar", mientras el modal de reprogramar está abierto.
let sesionReprogramarActual = null;

// Últimos feriados cargados, como lista de {fecha, motivo} ordenada
// ascendentemente por fecha (ver ordenarFeriados). El servidor los guarda
// como {"YYYY-MM-DD": "motivo"}; se convierten a lista aquí para poder
// recorrerlos y ordenarlos con facilidad en el panel.
let ultimosFeriadosCargados = [];

function ordenarFeriados(feriados) {
  return [...feriados].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}

function objetoFeriadosALista(objeto) {
  return ordenarFeriados(Object.entries(objeto).map(([fecha, motivo]) => ({ fecha, motivo })));
}

function construirTablaHorarioSemanal() {
  tablaHorarioSemanal.innerHTML = "";
  for (const dia of DIAS_SEMANA) {
    const fila = document.createElement("div");
    fila.className = "fila-horario-dia";
    fila.dataset.dia = dia.toLowerCase();

    const nombre = document.createElement("span");
    nombre.className = "nombre-dia";
    nombre.textContent = dia;

    const horaInicio = document.createElement("input");
    horaInicio.type = "time";
    horaInicio.className = "hora-inicio-dia";
    horaInicio.setAttribute("aria-label", `Hora de inicio, ${dia}`);

    const horaFin = document.createElement("input");
    horaFin.type = "time";
    horaFin.className = "hora-fin-dia";
    horaFin.setAttribute("aria-label", `Hora de fin, ${dia}`);

    fila.append(nombre, horaInicio, horaFin);
    tablaHorarioSemanal.appendChild(fila);
  }
}

construirTablaHorarioSemanal();

function leerHorarioSemanalFormulario() {
  const horarios = {};
  for (const fila of tablaHorarioSemanal.querySelectorAll(".fila-horario-dia")) {
    const dia = fila.dataset.dia;
    const horaInicio = fila.querySelector(".hora-inicio-dia").value;
    const horaFin = fila.querySelector(".hora-fin-dia").value;
    if (horaInicio && horaFin) {
      horarios[dia] = { hora_inicio: horaInicio, hora_fin: horaFin };
    }
  }
  return horarios;
}

function precargarHorarioSemanalFormulario(horarios) {
  for (const fila of tablaHorarioSemanal.querySelectorAll(".fila-horario-dia")) {
    const dia = fila.dataset.dia;
    const valor = horarios && horarios[dia];
    fila.querySelector(".hora-inicio-dia").value = valor ? valor.hora_inicio : "";
    fila.querySelector(".hora-fin-dia").value = valor ? valor.hora_fin : "";
  }
}

async function precargarConfiguracionSesiones(codigoCurso) {
  mensajeAsistenteSesiones.textContent = "";

  let configuracion = null;
  if (codigoCurso) {
    const respuesta = await fetch(`/api/sesiones-dictado/${encodeURIComponent(codigoCurso)}`);
    const datos = await respuesta.json();
    if (datos && datos.curso_codigo) {
      configuracion = datos;
    }
  }

  precargarHorarioSemanalFormulario(configuracion ? configuracion.horarios : null);

  if (configuracion) {
    configuracionSesionesActual = configuracion;
    botonVerSesiones.disabled = false;
  }
}

// 'codigoPreseleccionado' se usa cuando el asistente se abre desde el botón
// "Agregar/Editar horario de dictado" de una tarjeta de curso puntual (ver
// consultarEstadoCursos), para que ese curso ya salga elegido en el select
// en vez del primero de la lista.
function abrirAsistenteSesiones(codigoPreseleccionado) {
  campoCursoSesiones.innerHTML = "";
  // Solo se listan los cursos que ya tienen fecha de inicio/fin configurada
  // desde "Cursos activos": este asistente ya no las pide.
  for (const curso of cursosObtenidos) {
    if (!cursosFechas[curso.codigo]) continue;
    const opcion = document.createElement("option");
    opcion.value = curso.codigo;
    opcion.textContent = etiquetaCurso(curso);
    campoCursoSesiones.appendChild(opcion);
  }

  if (typeof codigoPreseleccionado === "string" && cursosFechas[codigoPreseleccionado]) {
    campoCursoSesiones.value = codigoPreseleccionado;
  }

  mensajeAsistenteSesiones.textContent = "";
  botonVerSesiones.disabled = true;
  precargarConfiguracionSesiones(campoCursoSesiones.value);
  dialogoSesiones.showModal();
}

campoCursoSesiones.addEventListener("change", () => {
  botonVerSesiones.disabled = true;
  precargarConfiguracionSesiones(campoCursoSesiones.value);
});

botonGenerarSesionesDictado.addEventListener("click", () => abrirAsistenteSesiones());
botonCancelarSesiones.addEventListener("click", () => dialogoSesiones.close());

async function guardarSesionesDictado() {
  const cursoSeleccionado = cursosObtenidos.find((curso) => curso.codigo === campoCursoSesiones.value);
  const horarios = leerHorarioSemanalFormulario();

  const datos = {
    curso_codigo: campoCursoSesiones.value,
    curso_nombre: cursoSeleccionado ? cursoSeleccionado.nombre : "",
    horarios,
  };

  if (!datos.curso_codigo) {
    mensajeAsistenteSesiones.textContent = "Selecciona un curso.";
    return;
  }

  if (Object.keys(horarios).length === 0) {
    mensajeAsistenteSesiones.textContent = "Marca al menos un día de la semana con hora de inicio y fin.";
    return;
  }

  for (const [dia, valor] of Object.entries(horarios)) {
    if (valor.hora_fin <= valor.hora_inicio) {
      mensajeAsistenteSesiones.textContent = `La hora de fin del ${dia} debe ser posterior a la de inicio.`;
      return;
    }
  }

  botonGuardarSesiones.disabled = true;
  const respuesta = await fetch("/api/sesiones-dictado/guardar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const resultado = await respuesta.json();
  botonGuardarSesiones.disabled = false;

  if (resultado.estado !== "ok") {
    mensajeAsistenteSesiones.textContent = resultado.error || "No se pudo guardar la configuración.";
    return;
  }

  mensajeAsistenteSesiones.textContent = "";
  configuracionSesionesActual = datos;
  botonVerSesiones.disabled = false;

  cursosSesiones[datos.curso_codigo] = datos;
  const elementos = elementosTarjetasCursos[datos.curso_codigo];
  if (elementos) {
    actualizarHorarioEnTarjeta(datos.curso_codigo, elementos.horario, elementos.botonHorario);
  }

  dialogoGuardadoSesionesOk.showModal();
}

botonGuardarSesiones.addEventListener("click", guardarSesionesDictado);
botonCerrarGuardadoSesionesOk.addEventListener("click", () => dialogoGuardadoSesionesOk.close());

// Reordena "Nombres Apellidos" -> "Apellidos Nombres" para nombres de 4
// palabras (el patrón peruano más común: 2 nombres + 2 apellidos). Si no
// calzan exactamente 4 palabras, se deja el nombre tal como llegó de
// Blackboard, para no adivinar de más.
function nombreDocenteParaSesion() {
  if (!nombreDocenteActual) {
    return "";
  }
  const palabras = nombreDocenteActual.trim().split(/\s+/);
  if (palabras.length === 4) {
    return `${palabras[2]} ${palabras[3]} ${palabras[0]} ${palabras[1]}`;
  }
  return nombreDocenteActual;
}

// Arma una fila "base" por cada sesión de dictado, desde fecha_inicio_curso
// hasta fecha_fin_curso, usando el horario semanal guardado. Son las fechas
// y horas originales, antes de aplicar cualquier reprogramación puntual.
function generarFilasSesiones(configuracion) {
  const filas = [];
  let fecha = configuracion.fecha_inicio_curso;

  while (fecha <= configuracion.fecha_fin_curso) {
    const dia = DIAS_SEMANA[indiceDiaSemana(fecha)].toLowerCase();
    const horario = configuracion.horarios[dia];

    if (horario) {
      filas.push({ fecha, horaInicio: horario.hora_inicio, horaFin: horario.hora_fin });
    }

    fecha = sumarDias(fecha, 1);
  }

  return filas;
}

// Aplica las reprogramaciones puntuales (por fecha original) a las filas
// base, reordena por la fecha/hora resultante y renombra cada sesión según
// su posición final: es lo que hace que, al reprogramar una sesión, toda la
// grilla se reordene y las SESIÓN 01/02/... queden actualizadas.
function aplicarReprogramaciones(filasBase, reprogramaciones) {
  const filas = filasBase.map((sesion) => {
    const cambio = reprogramaciones[sesion.fecha];
    return {
      fechaOriginal: sesion.fecha,
      horaInicioOriginal: sesion.horaInicio,
      horaFinOriginal: sesion.horaFin,
      fecha: cambio ? cambio.fecha_nueva : sesion.fecha,
      horaInicio: cambio ? cambio.hora_inicio : sesion.horaInicio,
      horaFin: cambio ? cambio.hora_fin : sesion.horaFin,
      detalleCambio: cambio ? cambio.detalle : "",
      modificado: Boolean(cambio),
    };
  });

  filas.sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    return a.horaInicio < b.horaInicio ? -1 : a.horaInicio > b.horaInicio ? 1 : 0;
  });

  const codigoCorto = configuracionSesionesActual.curso_nombre.split(" ")[0];
  const nombreSinCodigo = configuracionSesionesActual.curso_nombre.slice(codigoCorto.length + 1);
  const nombreDocenteSesion = nombreDocenteParaSesion();

  filas.forEach((sesion, indice) => {
    const numeroSesion = String(indice + 1).padStart(2, "0");
    // 'nombreCorto' es lo que se ve en la columna de la tabla; 'sesion' es
    // el nombre completo (con curso y docente), reservado para los modales
    // de "Cambiar" y "Detalle".
    sesion.nombreCorto = `SESIÓN ${numeroSesion}`;
    sesion.sesion = `SESIÓN ${numeroSesion} - ${nombreSinCodigo} (${codigoCorto}) - ${nombreDocenteSesion}`;
  });

  return filas;
}

function actualizarResaltadoFeriados() {
  const feriados = new Set(ultimosFeriadosCargados.map((feriado) => feriado.fecha));
  for (const fila of cuerpoTablaSesiones.querySelectorAll("tr[data-fecha]")) {
    fila.classList.toggle("fila-feriado", feriados.has(fila.dataset.fecha));
  }
}

// Dibuja la tabla de "Ver Sesiones" a partir de filasBaseSesionesActuales +
// reprogramacionesCurso (ya cargadas). Se usa tanto al abrir el modal como
// después de guardar una reprogramación, sin tener que volver a pedir nada
// al servidor salvo la reprogramación misma.
function renderizarTablaSesiones() {
  cuerpoTablaSesiones.innerHTML = "";

  const filas = aplicarReprogramaciones(filasBaseSesionesActuales, reprogramacionesCurso);

  if (filas.length === 0) {
    const fila = document.createElement("tr");
    const celda = document.createElement("td");
    celda.colSpan = 5;
    celda.textContent = "No hay sesiones desde el inicio hasta el fin del curso, con el horario configurado.";
    fila.appendChild(celda);
    cuerpoTablaSesiones.appendChild(fila);
    return;
  }

  for (const sesion of filas) {
    const fila = document.createElement("tr");
    fila.dataset.fecha = sesion.fecha;
    fila.classList.toggle("fila-modificada", sesion.modificado);

    const columnas = [sesion.nombreCorto, formatearFechaCorta(sesion.fecha), sesion.horaInicio, sesion.horaFin];
    for (const valor of columnas) {
      const celda = document.createElement("td");
      celda.textContent = valor;
      fila.appendChild(celda);
    }

    const celdaAcciones = document.createElement("td");
    celdaAcciones.className = "celda-acciones-sesion";

    const botonCambiar = document.createElement("button");
    botonCambiar.type = "button";
    botonCambiar.className = "boton-pequeno";
    botonCambiar.textContent = "Cambiar";
    botonCambiar.addEventListener("click", () => abrirModalReprogramarSesion(sesion));

    const botonDetalle = document.createElement("button");
    botonDetalle.type = "button";
    botonDetalle.className = "boton-pequeno";
    botonDetalle.textContent = "Detalle";
    botonDetalle.addEventListener("click", () => abrirModalDetalleSesion(sesion));

    celdaAcciones.append(botonCambiar, botonDetalle);
    fila.appendChild(celdaAcciones);

    cuerpoTablaSesiones.appendChild(fila);
  }

  actualizarResaltadoFeriados();
}

async function abrirVistaSesiones() {
  cuerpoTablaSesiones.innerHTML = "";

  if (!configuracionSesionesActual) {
    return;
  }

  // La fecha de inicio/fin del curso ya no vive en esta configuración: se
  // toma de "Cursos activos" (cursosFechas), la fuente única para ambas
  // herramientas.
  const fechasCurso = cursosFechas[configuracionSesionesActual.curso_codigo];
  if (!fechasCurso) {
    return;
  }

  const [respuestaFeriados, respuestaReprogramaciones] = await Promise.all([
    fetch("/api/feriados"),
    fetch(`/api/sesiones-dictado/${encodeURIComponent(configuracionSesionesActual.curso_codigo)}/reprogramaciones`),
  ]);
  const datosFeriados = await respuestaFeriados.json();
  ultimosFeriadosCargados = objetoFeriadosALista(datosFeriados.feriados || {});
  reprogramacionesCurso = await respuestaReprogramaciones.json();

  filasBaseSesionesActuales = generarFilasSesiones({ ...configuracionSesionesActual, ...fechasCurso });

  renderizarTablaSesiones();
  dialogoVerSesiones.showModal();
}

botonVerSesiones.addEventListener("click", abrirVistaSesiones);
botonCerrarVerSesiones.addEventListener("click", () => dialogoVerSesiones.close());

// --- Generar Sesiones en Blackboard ---
// Cada fila se crea como una sesión real de Blackboard Collaborate (no un
// anuncio: es una herramienta distinta dentro de Blackboard). Reutiliza el
// mismo diálogo de confirmación y de resultado que "Generar en Blackboard"
// de Anuncios Semanales, pero llama a un endpoint propio que automatiza el
// formulario de Collaborate (ver willaq/dictado/publicar.py). Solo se
// crean las sesiones desde HOY en adelante (las pasadas ya sucedieron),
// tomando la fecha/hora ya reprogramada si corresponde.
async function generarSesionesEnBlackboard() {
  if (!configuracionSesionesActual) {
    return;
  }

  const codigoCurso = configuracionSesionesActual.curso_codigo;
  const cursoInfo = cursosObtenidos.find((curso) => curso.codigo === codigoCurso);
  if (!cursoInfo || !cursoInfo.id) {
    mostrarResultadoBlackboard(
      "No se pudo identificar el curso",
      'Vuelve a hacer clic en "Obtener Cursos Activos" para actualizar la lista de cursos, y luego intenta de nuevo.'
    );
    return;
  }

  const hoy = fechaHoyISO();
  const filas = aplicarReprogramaciones(filasBaseSesionesActuales, reprogramacionesCurso);
  const sesionesAGenerar = filas
    .filter((sesion) => sesion.fecha >= hoy)
    .map((sesion) => ({
      titulo: sesion.sesion,
      fecha: sesion.fecha,
      hora_inicio: sesion.horaInicio,
      hora_fin: sesion.horaFin,
    }));

  if (sesionesAGenerar.length === 0) {
    mostrarResultadoBlackboard("Nada que generar", "No hay sesiones desde hoy en adelante para publicar.");
    return;
  }

  // No se pregunta dónde: el servidor usa Blackboard Collaborate si el
  // curso lo tiene y, si no, Class for Teams (ver willaq/web/servidor.py).
  const confirmado = await confirmarGenerarEnBlackboard(
    `Esto creará ${sesionesAGenerar.length} sesión(es) reales en el curso "${cursoInfo.nombre}", ` +
      `desde hoy en adelante: en Blackboard Collaborate si el curso lo tiene, o si no en Class for Teams. ` +
      `¿Deseas continuar?`
  );
  if (!confirmado) {
    return;
  }

  botonGenerarSesionesEnBlackboard.disabled = true;
  const textoOriginal = botonGenerarSesionesEnBlackboard.textContent;
  botonGenerarSesionesEnBlackboard.textContent = "Generando...";
  textoCargandoSesionesBlackboard.textContent = "Creando sesiones, esto puede tardar varios minutos...";

  try {
    const resultado = await ejecutarTareaDeFondo(
      "/api/sesiones-dictado/generar-en-blackboard",
      "/api/sesiones-dictado/generar-en-blackboard/estado",
      { id_curso: cursoInfo.id, sesiones: sesionesAGenerar },
      cargandoSesionesBlackboard,
      textoCargandoSesionesBlackboard
    );

    if (resultado.estado === "error") {
      mostrarResultadoBlackboard("No se pudo generar", resultado.error || "No se pudo generar las sesiones.");
      return;
    }

    const nombreDestino = resultado.destino || "Blackboard";
    let mensajeResultado = `Se crearon ${resultado.publicados} de ${sesionesAGenerar.length} sesión(es) en ${nombreDestino}.`;
    if (resultado.omitidos) {
      mensajeResultado += ` ${resultado.omitidos} ya estaban programadas y se omitieron.`;
    }
    if (resultado.fallidos && resultado.fallidos.length > 0) {
      mensajeResultado += ` No se pudieron publicar: ${resultado.fallidos.join(", ")}.`;
    }
    mostrarResultadoBlackboard(
      resultado.fallidos && resultado.fallidos.length > 0 ? "Generado con avisos" : "Listo",
      mensajeResultado
    );
  } catch (error) {
    mostrarResultadoBlackboard("No se pudo generar", error.message);
  } finally {
    botonGenerarSesionesEnBlackboard.disabled = false;
    botonGenerarSesionesEnBlackboard.textContent = textoOriginal;
  }
}

botonGenerarSesionesEnBlackboard.addEventListener("click", generarSesionesEnBlackboard);

// --- Eliminar sesiones no iniciadas de Blackboard ---
// Contraparte de "Generar en Blackboard": no calcula nombres localmente,
// entra a la lista real de Collaborate del curso y elimina las que
// Blackboard mismo marca como "(aún no ha comenzado)" (ver
// willaq/dictado/publicar.py). Nunca incluye una sesión que ya comenzó,
// que ya finalizó, ni la sala del curso. Usa su propio diálogo de
// confirmación (no el genérico de "Generar"), porque es una acción
// destructiva y el texto/botón deben dejarlo clarísimo.
function confirmarEliminarSesiones(mensaje) {
  return new Promise((resolve) => {
    mensajeConfirmarEliminarSesiones.textContent = mensaje;

    function aceptar() {
      limpiar();
      dialogoConfirmarEliminarSesiones.close();
      resolve(true);
    }
    function cancelar() {
      limpiar();
      dialogoConfirmarEliminarSesiones.close();
      resolve(false);
    }
    function limpiar() {
      botonConfirmarEliminarSesiones.removeEventListener("click", aceptar);
      botonCancelarEliminarSesiones.removeEventListener("click", cancelar);
    }

    botonConfirmarEliminarSesiones.addEventListener("click", aceptar);
    botonCancelarEliminarSesiones.addEventListener("click", cancelar);
    dialogoConfirmarEliminarSesiones.showModal();
  });
}

async function eliminarSesionesNoIniciadas() {
  if (!configuracionSesionesActual) {
    return;
  }

  const codigoCurso = configuracionSesionesActual.curso_codigo;
  const cursoInfo = cursosObtenidos.find((curso) => curso.codigo === codigoCurso);
  if (!cursoInfo || !cursoInfo.id) {
    mostrarResultadoBlackboard(
      "No se pudo identificar el curso",
      'Vuelve a hacer clic en "Obtener Cursos Activos" para actualizar la lista de cursos, y luego intenta de nuevo.'
    );
    return;
  }

  const confirmado = await confirmarEliminarSesiones(
    `Esto entrará a Blackboard, en el curso "${cursoInfo.nombre}", y eliminará TODAS las sesiones de Collaborate ` +
      `que Blackboard mismo marque como que aún no han comenzado. No se tocará ninguna sesión que ya esté en curso, ` +
      `que ya haya finalizado, ni la sala del curso. Esta acción no se puede deshacer. ¿Deseas continuar?`
  );
  if (!confirmado) {
    return;
  }

  botonEliminarSesionesNoIniciadas.disabled = true;
  const textoOriginal = botonEliminarSesionesNoIniciadas.textContent;
  botonEliminarSesionesNoIniciadas.textContent = "Eliminando...";
  textoCargandoSesionesBlackboard.textContent = "Eliminando sesiones en Blackboard, esto puede tardar varios minutos...";

  try {
    const resultado = await ejecutarTareaDeFondo(
      "/api/sesiones-dictado/eliminar-en-blackboard",
      "/api/sesiones-dictado/eliminar-en-blackboard/estado",
      { id_curso: cursoInfo.id },
      cargandoSesionesBlackboard,
      textoCargandoSesionesBlackboard
    );

    if (resultado.estado === "error" && !resultado.eliminados) {
      mostrarResultadoBlackboard("No se pudo eliminar", resultado.error || "No se pudo eliminar las sesiones en Blackboard.");
      return;
    }

    let mensajeResultado = `Se eliminaron ${resultado.eliminados} sesión(es) de Collaborate en Blackboard que aún no habían comenzado.`;
    if (resultado.fallidos && resultado.fallidos.length > 0) {
      mensajeResultado += ` No se pudieron eliminar: ${resultado.fallidos.join(", ")}.`;
    }
    mostrarResultadoBlackboard(
      resultado.fallidos && resultado.fallidos.length > 0 ? "Eliminado con avisos" : "Listo",
      mensajeResultado
    );
  } catch (error) {
    mostrarResultadoBlackboard("No se pudo eliminar", error.message);
  } finally {
    botonEliminarSesionesNoIniciadas.disabled = false;
    botonEliminarSesionesNoIniciadas.textContent = textoOriginal;
  }
}

botonEliminarSesionesNoIniciadas.addEventListener("click", eliminarSesionesNoIniciadas);

// --- Reprogramar / ver detalle de una sesión puntual ---

// La hora de fin no se edita a mano: se recalcula siempre a partir de la
// hora de inicio elegida más la duración de la sesión ORIGINAL (antes de
// cualquier reprogramación), para no cambiar sin querer cuánto dura la
// clase al moverla de fecha/hora.
function actualizarHoraFinReprogramada() {
  if (!sesionReprogramarActual) {
    return;
  }
  const duracionMinutos =
    minutosDesdeHora(sesionReprogramarActual.horaFinOriginal) -
    minutosDesdeHora(sesionReprogramarActual.horaInicioOriginal);
  campoHoraFinReprogramada.value = horaDesdeMinutos(
    minutosDesdeHora(campoHoraInicioReprogramada.value) + duracionMinutos
  );
}

function abrirModalReprogramarSesion(sesion) {
  sesionReprogramarActual = sesion;
  nombreSesionReprogramar.textContent = sesion.sesion;
  establecerFecha("campo-fecha-reprogramada", sesion.fecha);
  campoHoraInicioReprogramada.value = sesion.horaInicio;
  campoDetalleReprogramada.value = sesion.detalleCambio || "";
  mensajeReprogramarSesion.textContent = "";
  actualizarHoraFinReprogramada();
  dialogoReprogramarSesion.showModal();
}

campoHoraInicioReprogramada.addEventListener("change", actualizarHoraFinReprogramada);

async function guardarReprogramacionSesion() {
  if (!sesionReprogramarActual || !configuracionSesionesActual) {
    return;
  }

  const datos = {
    curso_codigo: configuracionSesionesActual.curso_codigo,
    fecha_original: sesionReprogramarActual.fechaOriginal,
    fecha_nueva: campoFechaReprogramada.value,
    hora_inicio: campoHoraInicioReprogramada.value,
    hora_fin: campoHoraFinReprogramada.value,
    detalle: campoDetalleReprogramada.value.trim(),
  };

  if (!datos.fecha_nueva || !datos.hora_inicio || !datos.hora_fin) {
    mensajeReprogramarSesion.textContent = "Completa la fecha y las horas.";
    return;
  }

  if (!datos.detalle) {
    mensajeReprogramarSesion.textContent = "Indica el detalle (motivo) del cambio.";
    return;
  }

  if (datos.hora_fin <= datos.hora_inicio) {
    mensajeReprogramarSesion.textContent = "La hora de fin debe ser posterior a la de inicio.";
    return;
  }

  botonGuardarReprogramarSesion.disabled = true;
  const respuesta = await fetch("/api/sesiones-dictado/reprogramar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const resultado = await respuesta.json();
  botonGuardarReprogramarSesion.disabled = false;

  if (resultado.estado !== "ok") {
    mensajeReprogramarSesion.textContent = resultado.error || "No se pudo guardar la reprogramación.";
    return;
  }

  reprogramacionesCurso = resultado.reprogramaciones;
  dialogoReprogramarSesion.close();
  renderizarTablaSesiones();
}

botonGuardarReprogramarSesion.addEventListener("click", guardarReprogramacionSesion);
botonCancelarReprogramarSesion.addEventListener("click", () => dialogoReprogramarSesion.close());

function abrirModalDetalleSesion(sesion) {
  nombreSesionDetalle.textContent = sesion.sesion;
  detalleFechaOriginal.textContent = formatearFechaCorta(sesion.fechaOriginal);
  detalleHoraOriginal.textContent = `${sesion.horaInicioOriginal} - ${sesion.horaFinOriginal}`;
  detalleMotivoCambioFila.classList.toggle("oculto", !sesion.modificado);
  detalleMotivoCambio.textContent = sesion.detalleCambio || "";
  dialogoDetalleSesion.showModal();
}

botonCerrarDetalleSesion.addEventListener("click", () => dialogoDetalleSesion.close());

// --- Feriados ---
// Lista editable (agregar/quitar) usada para marcar en rojo las sesiones
// de dictado que caen en un día no laborable. Cada cambio se guarda de
// inmediato (no hay un botón "Guardar" aparte para esto).

function renderizarListaFeriados(feriados) {
  listaFeriados.innerHTML = "";
  const ordenados = ordenarFeriados(feriados);

  if (ordenados.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No hay feriados guardados.";
    listaFeriados.appendChild(item);
    return;
  }

  for (const feriado of ordenados) {
    const item = document.createElement("li");

    const info = document.createElement("span");
    info.className = "info-feriado";

    const fecha = document.createElement("span");
    fecha.className = "fecha-feriado";
    fecha.textContent = formatearFechaCorta(feriado.fecha);

    const motivo = document.createElement("span");
    motivo.className = "motivo-feriado";
    motivo.textContent = feriado.motivo || "Sin motivo indicado";

    info.append(fecha, motivo);

    const botonQuitar = document.createElement("button");
    botonQuitar.type = "button";
    botonQuitar.className = "boton-quitar-feriado";
    botonQuitar.textContent = "Quitar";
    botonQuitar.addEventListener("click", () => quitarFeriado(feriado.fecha));

    item.append(info, botonQuitar);
    listaFeriados.appendChild(item);
  }
}

async function guardarListaFeriados(feriados) {
  const objeto = {};
  for (const feriado of feriados) {
    objeto[feriado.fecha] = feriado.motivo || "";
  }

  const respuesta = await fetch("/api/feriados", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ feriados: objeto }),
  });
  const resultado = await respuesta.json();
  ultimosFeriadosCargados = objetoFeriadosALista(resultado.feriados || {});
  renderizarListaFeriados(ultimosFeriadosCargados);
}

function quitarFeriado(fecha) {
  guardarListaFeriados(ultimosFeriadosCargados.filter((feriado) => feriado.fecha !== fecha));
}

function agregarFeriado() {
  const fecha = campoNuevoFeriado.value;
  const motivo = campoMotivoNuevoFeriado.value.trim();
  mensajeFeriados.textContent = "";

  if (!fecha || !motivo) {
    mensajeFeriados.textContent = "Completa la fecha y el motivo antes de agregar.";
    return;
  }

  // Si la fecha ya estaba en la lista, esto reemplaza su motivo en vez de
  // duplicarla.
  const sinEsaFecha = ultimosFeriadosCargados.filter((feriado) => feriado.fecha !== fecha);
  guardarListaFeriados([...sinEsaFecha, { fecha, motivo }]);

  establecerFecha("campo-nuevo-feriado", "");
  campoMotivoNuevoFeriado.value = "";
}

async function abrirFeriados() {
  const respuesta = await fetch("/api/feriados");
  const datos = await respuesta.json();
  ultimosFeriadosCargados = objetoFeriadosALista(datos.feriados || {});
  mensajeFeriados.textContent = "";
  renderizarListaFeriados(ultimosFeriadosCargados);
  dialogoFeriados.showModal();
}

botonAbrirFeriados.addEventListener("click", abrirFeriados);
// Mismo modal, accesible también directo desde la lista de Herramientas,
// sin tener que pasar por "Generar Sesiones Dictado" > "Ver Sesiones".
botonAbrirFeriadosTool.addEventListener("click", abrirFeriados);
botonAgregarFeriado.addEventListener("click", agregarFeriado);
botonCerrarFeriados.addEventListener("click", () => {
  dialogoFeriados.close();
  // Si la grilla de sesiones sigue abierta detrás, refleja los cambios de
  // feriados de inmediato, sin tener que volver a generarla.
  actualizarResaltadoFeriados();
});

// --- Obtener Notas ---
// Todo lo que se descarga (los tipos de nota de un curso, y las notas de
// todos los alumnos de cada tipo) queda guardado en disco del lado del
// servidor. Por eso abrir este diálogo no consulta Blackboard: muestra lo
// último guardado, al instante. Blackboard se consulta solo cuando el
// docente pulsa un botón, y siempre para una cosa concreta: "Buscar tipos
// de nota" para la lista de tipos, y el "Obtener" de una fila para las
// notas de ese tipo. Volver a pulsarlos es la forma de actualizar.
// Ninguna de las dos consultas escribe nada en Blackboard.

const dialogoNotas = document.getElementById("dialogo-notas");
const campoCursoNotas = document.getElementById("campo-curso-notas");
const listaTiposNotas = document.getElementById("lista-tipos-notas");
const fechaTiposNotas = document.getElementById("fecha-tipos-notas");
const mensajeNotas = document.getElementById("mensaje-notas");
const cargandoNotas = document.getElementById("cargando-notas");
const textoCargandoNotas = document.getElementById("texto-cargando-notas");
const resumenNotas = document.getElementById("resumen-notas");
const contenedorTablaNotas = document.getElementById("contenedor-tabla-notas");
const cuerpoTablaNotas = document.getElementById("cuerpo-tabla-notas");
const botonBuscarTiposNotas = document.getElementById("boton-buscar-tipos-notas");
const botonCerrarNotas = document.getElementById("boton-cerrar-notas");

const botonAgregarRecurso = document.getElementById("boton-agregar-recurso");
const formularioRecurso = document.getElementById("formulario-recurso");
const tituloFormularioRecurso = document.getElementById("titulo-formulario-recurso");
const campoTipoRecurso = document.getElementById("campo-tipo-recurso");
const campoNombreRecurso = document.getElementById("campo-nombre-recurso");
const campoUrlRecurso = document.getElementById("campo-url-recurso");
const campoColumnaRecurso = document.getElementById("campo-columna-recurso");
const botonCargarRecurso = document.getElementById("boton-cargar-recurso");
const botonCancelarRecurso = document.getElementById("boton-cancelar-recurso");

// Lo guardado del curso que está a la vista: sus tipos de nota, y las
// notas ya descargadas de cada tipo ({nombre: {alumnos, sobre, obtenido_en}}).
let tiposNotaActuales = [];
let fechaTiposNotaActual = null;
let notasGuardadasActuales = {};
// Las notas que no vienen de Blackboard (formularios). Van en la misma
// lista que los tipos, pero se manejan distinto: se cargan desde su URL.
let recursosNotaActuales = [];
// Cuando se está editando un recurso ya cargado, su nombre original: hace
// falta para reemplazarlo aunque le cambien el nombre.
let recursoEnEdicion = null;

function fechaLegibleNotas(iso) {
  if (!iso) {
    return "";
  }
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return "";
  }
  const dia = String(fecha.getDate()).padStart(2, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const anio = fecha.getFullYear();
  const horas = String(fecha.getHours()).padStart(2, "0");
  const minutos = String(fecha.getMinutes()).padStart(2, "0");
  return `${dia}/${mes}/${anio} a las ${horas}:${minutos}`;
}

function limpiarResultadoNotas() {
  resumenNotas.classList.add("oculto");
  resumenNotas.textContent = "";
  contenedorTablaNotas.classList.add("oculto");
  cuerpoTablaNotas.innerHTML = "";
}

function cursoNotasSeleccionado() {
  return cursosObtenidos.find((curso) => curso.codigo === campoCursoNotas.value);
}

function celdaNota(alumno) {
  // Solo el número: sobre cuánto es la nota se dice una vez en el resumen
  // de arriba, así que repetir "/ 20" en cada fila solo estorbaba.
  // Blackboard muestra "--" cuando todavía no hay nota puesta; eso se marca
  // con una raya para no inventar un 0 que nadie puso.
  return alumno.nota && alumno.nota !== "--" ? alumno.nota : "—";
}

// --- La lista de tipos de nota, con un botón "Obtener" y otro "Ver" ---

function crearFilaTipoNota(elemento) {
  const guardado = notasGuardadasActuales[elemento.nombre];

  const item = document.createElement("li");
  item.className = "item-tipo-nota";

  const datos = document.createElement("div");
  const nombre = document.createElement("p");
  nombre.className = "nombre-tipo-nota";
  nombre.textContent = elemento.categoria
    ? `${elemento.nombre} (${elemento.categoria})`
    : elemento.nombre;

  const detalle = document.createElement("p");
  detalle.className = "detalle-tipo-nota";
  detalle.textContent = guardado
    ? `${(guardado.alumnos || []).length} alumno(s), descargadas el ${fechaLegibleNotas(guardado.obtenido_en)}`
    : "Todavía no se descargan sus notas";
  datos.append(nombre, detalle);

  const botonObtener = document.createElement("button");
  botonObtener.type = "button";
  botonObtener.className = "boton-pequeno";
  botonObtener.textContent = guardado ? "Actualizar" : "Obtener";

  const botonVer = document.createElement("button");
  botonVer.type = "button";
  botonVer.className = "boton-pequeno";
  botonVer.textContent = "Ver";
  // "Ver" solo tiene sentido si ya hay notas descargadas de ese tipo.
  botonVer.disabled = !guardado;

  botonObtener.addEventListener("click", () => obtenerNotasDeTipo(elemento.nombre));
  botonVer.addEventListener("click", () => verNotasDeTipo(elemento.nombre));

  item.append(datos, botonObtener, botonVer);
  return item;
}

// Un recurso se ve como un tipo más, pero sus botones son otros: no hay
// nada que "obtener" de Blackboard, se vuelve a leer su Excel. Por eso
// "Actualizar" reabre el formulario con sus datos en vez de descargar.
function crearFilaRecursoNota(recurso) {
  const guardado = notasGuardadasActuales[recurso.nombre];

  const item = document.createElement("li");
  item.className = "item-tipo-nota";

  const datos = document.createElement("div");
  const nombre = document.createElement("p");
  nombre.className = "nombre-tipo-nota";
  nombre.textContent = `${recurso.nombre} (Formulario)`;

  const detalle = document.createElement("p");
  detalle.className = "detalle-tipo-nota";
  detalle.textContent = guardado
    ? `${(guardado.alumnos || []).length} alumno(s) desde la columna ${recurso.columna}, leídas el ${fechaLegibleNotas(guardado.obtenido_en)}`
    : `Columna ${recurso.columna}; todavía no se leen sus notas`;
  datos.append(nombre, detalle);

  const botonActualizar = document.createElement("button");
  botonActualizar.type = "button";
  botonActualizar.className = "boton-pequeno";
  botonActualizar.textContent = "Actualizar";
  botonActualizar.addEventListener("click", () => abrirFormularioRecurso(recurso));

  const botonVer = document.createElement("button");
  botonVer.type = "button";
  botonVer.className = "boton-pequeno";
  botonVer.textContent = "Ver";
  botonVer.disabled = !guardado;
  botonVer.addEventListener("click", () => verNotasDeTipo(recurso.nombre));

  const botonQuitar = document.createElement("button");
  botonQuitar.type = "button";
  botonQuitar.className = "boton-pequeno";
  botonQuitar.textContent = "Quitar";
  botonQuitar.addEventListener("click", () => quitarRecursoNota(recurso.nombre));

  item.append(datos, botonActualizar, botonVer, botonQuitar);
  return item;
}

function renderizarTiposNota() {
  fechaTiposNotas.textContent = fechaTiposNotaActual
    ? `Tipos de nota obtenidos el ${fechaLegibleNotas(fechaTiposNotaActual)}`
    : "";

  listaTiposNotas.innerHTML = "";
  if (tiposNotaActuales.length === 0 && recursosNotaActuales.length === 0) {
    const item = document.createElement("li");
    item.className = "mensaje-cursos";
    item.textContent =
      'Todavía no hay tipos de nota. Pulsa "Buscar tipos de nota" o "Agregar recurso".';
    listaTiposNotas.appendChild(item);
    return;
  }

  for (const elemento of tiposNotaActuales) {
    listaTiposNotas.appendChild(crearFilaTipoNota(elemento));
  }
  for (const recurso of recursosNotaActuales) {
    listaTiposNotas.appendChild(crearFilaRecursoNota(recurso));
  }
}

function bloquearBotonesTiposNota(bloqueado) {
  botonBuscarTiposNotas.disabled = bloqueado;
  for (const boton of listaTiposNotas.querySelectorAll("button")) {
    boton.disabled = bloqueado;
  }
  if (!bloqueado) {
    // Al desbloquear se vuelve a dibujar la lista, para que cada "Ver"
    // recupere su estado real (habilitado solo si hay notas guardadas).
    renderizarTiposNota();
  }
}

// --- Lo guardado, que es lo que se muestra al abrir el diálogo ---

async function cargarNotasGuardadasDelCurso() {
  const curso = cursoNotasSeleccionado();
  tiposNotaActuales = [];
  fechaTiposNotaActual = null;
  notasGuardadasActuales = {};
  recursosNotaActuales = [];
  limpiarResultadoNotas();

  if (curso) {
    try {
      const respuesta = await fetch(`/api/notas/guardadas/${encodeURIComponent(curso.codigo)}`);
      const datos = await respuesta.json();
      tiposNotaActuales = datos.elementos || [];
      fechaTiposNotaActual = datos.obtenido_en;
      notasGuardadasActuales = datos.notas || {};
      recursosNotaActuales = datos.recursos || [];
    } catch (error) {
      // Si no hay nada guardado (o no se pudo leer), simplemente se queda
      // la lista vacía, que ya invita a buscar los tipos: mostrar un aviso
      // aquí solo sumaba ruido junto al resto de mensajes del diálogo.
    }
  }

  renderizarTiposNota();
}

// --- Consultas reales a Blackboard ---

async function buscarTiposNotaEnBlackboard() {
  const curso = cursoNotasSeleccionado();
  limpiarResultadoNotas();

  if (!curso || !curso.id) {
    mensajeNotas.textContent =
      'No se pudo identificar el curso. Vuelve a hacer clic en "Obtener Cursos Activos" e intenta de nuevo.';
    return;
  }

  mensajeNotas.textContent = "";
  textoCargandoNotas.textContent = "Buscando los exámenes y actividades del curso...";
  bloquearBotonesTiposNota(true);

  try {
    const resultado = await ejecutarTareaDeFondo(
      "/api/notas/elementos",
      "/api/notas/elementos/estado",
      { id_curso: curso.id, codigo_curso: curso.codigo },
      cargandoNotas,
      null
    );

    if (resultado.estado !== "ok") {
      mensajeNotas.textContent = resultado.error || "No se pudieron obtener los exámenes del curso.";
      return;
    }
    if ((resultado.elementos || []).length === 0) {
      mensajeNotas.textContent = "Este curso no tiene exámenes ni actividades con notas por alumno.";
    }
    // Se relee lo guardado en vez de usar solo la respuesta: así la lista
    // queda con la fecha real de guardado y con las notas que ya hubiera
    // descargadas de cada tipo.
    await cargarNotasGuardadasDelCurso();
  } catch (error) {
    mensajeNotas.textContent = error.message;
  } finally {
    bloquearBotonesTiposNota(false);
  }
}

// --- Recursos: notas que no vienen de Blackboard ---
// Por ahora solo formularios: el docente escribe el nombre, la URL del
// Excel con los resultados y en qué columna están las notas (eso último no
// se puede adivinar, porque solo él sabe cuál de las preguntas es la
// calificada). Al cargarlo pasa a ser un tipo más de la lista.

function llenarColumnasRecurso() {
  if (campoColumnaRecurso.options.length) {
    return;
  }
  for (let i = 0; i < 26; i++) {
    const letra = String.fromCharCode(65 + i);
    const opcion = document.createElement("option");
    opcion.value = letra;
    opcion.textContent = letra;
    campoColumnaRecurso.appendChild(opcion);
  }
}

function abrirFormularioRecurso(recurso) {
  llenarColumnasRecurso();
  recursoEnEdicion = recurso ? recurso.nombre : null;

  tituloFormularioRecurso.textContent = recurso
    ? `Actualizar "${recurso.nombre}"`
    : "Nuevo recurso de notas";
  campoTipoRecurso.value = (recurso && recurso.tipo) || "formulario";
  campoNombreRecurso.value = (recurso && recurso.nombre) || "";
  campoUrlRecurso.value = (recurso && recurso.url) || "";
  campoColumnaRecurso.value = (recurso && recurso.columna) || "A";

  mensajeNotas.textContent = "";
  formularioRecurso.classList.remove("oculto");
  campoNombreRecurso.focus();
}

function cerrarFormularioRecurso() {
  formularioRecurso.classList.add("oculto");
  recursoEnEdicion = null;
}

async function cargarRecursoNota() {
  const curso = cursoNotasSeleccionado();
  const nombre = campoNombreRecurso.value.trim();
  const url = campoUrlRecurso.value.trim();

  if (!curso) {
    mensajeNotas.textContent = "Elige un curso primero.";
    return;
  }
  if (!nombre || !url) {
    mensajeNotas.textContent = "Escribe el nombre y la URL del recurso.";
    return;
  }

  // Si le cambiaron el nombre a un recurso que ya existía, se quita el
  // viejo: si no, quedarían dos filas para la misma nota.
  if (recursoEnEdicion && recursoEnEdicion !== nombre) {
    await fetch("/api/notas/recursos/eliminar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo_curso: curso.codigo, nombre: recursoEnEdicion }),
    });
  }

  mensajeNotas.textContent = "";
  textoCargandoNotas.textContent = "Abriendo el Excel del formulario con tu sesión...";
  bloquearBotonesTiposNota(true);
  botonCargarRecurso.disabled = true;

  try {
    const resultado = await ejecutarTareaDeFondo(
      "/api/notas/recursos/cargar",
      "/api/notas/recursos/estado",
      {
        codigo_curso: curso.codigo,
        nombre,
        tipo: campoTipoRecurso.value,
        url,
        columna: campoColumnaRecurso.value,
      },
      cargandoNotas,
      null
    );
    cerrarFormularioRecurso();
    mensajeNotas.textContent = `Se leyeron ${resultado.alumnos} alumno(s) de "${resultado.nombre}".`;
    await cargarNotasGuardadasDelCurso();
  } catch (error) {
    mensajeNotas.textContent = error.message;
  } finally {
    botonCargarRecurso.disabled = false;
    bloquearBotonesTiposNota(false);
  }
}

async function quitarRecursoNota(nombre) {
  const curso = cursoNotasSeleccionado();
  if (!curso) {
    return;
  }
  await fetch("/api/notas/recursos/eliminar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo_curso: curso.codigo, nombre }),
  });
  await cargarNotasGuardadasDelCurso();
}

botonAgregarRecurso.addEventListener("click", () => abrirFormularioRecurso(null));
botonCargarRecurso.addEventListener("click", cargarRecursoNota);
botonCancelarRecurso.addEventListener("click", cerrarFormularioRecurso);

async function obtenerNotasDeTipo(nombreElemento) {
  const curso = cursoNotasSeleccionado();
  if (!curso || !curso.id) {
    return;
  }

  limpiarResultadoNotas();
  mensajeNotas.textContent = "";
  textoCargandoNotas.textContent = `Leyendo las notas de "${nombreElemento}"...`;
  bloquearBotonesTiposNota(true);

  try {
    const resultado = await ejecutarTareaDeFondo(
      "/api/notas/obtener",
      "/api/notas/obtener/estado",
      { id_curso: curso.id, codigo_curso: curso.codigo, elemento: nombreElemento },
      cargandoNotas,
      textoCargandoNotas
    );

    if (resultado.estado !== "ok") {
      mensajeNotas.textContent = resultado.error || "No se pudieron obtener las notas.";
      return;
    }
    await cargarNotasGuardadasDelCurso();
  } catch (error) {
    mensajeNotas.textContent = error.message;
  } finally {
    bloquearBotonesTiposNota(false);
  }
}

// --- Ver, que solo muestra lo ya descargado ---

function verNotasDeTipo(nombreElemento) {
  const guardado = notasGuardadasActuales[nombreElemento];
  if (!guardado) {
    return;
  }

  const alumnos = guardado.alumnos || [];
  cuerpoTablaNotas.innerHTML = "";

  alumnos.forEach((alumno, indice) => {
    const fila = document.createElement("tr");
    const valores = [String(indice + 1), alumno.alumno || "", celdaNota(alumno)];
    for (const valor of valores) {
      const celda = document.createElement("td");
      celda.textContent = valor;
      fila.appendChild(celda);
    }
    cuerpoTablaNotas.appendChild(fila);
  });

  const conNota = alumnos.filter((alumno) => alumno.nota && alumno.nota !== "--").length;
  const automaticas = alumnos.filter((alumno) => alumno.nota_automatica).length;
  resumenNotas.textContent =
    `${nombreElemento}: ${alumnos.length} alumno(s), ${conNota} con nota puesta` +
    (guardado.sobre ? ` (sobre ${guardado.sobre})` : "") +
    (automaticas ? `, ${automaticas} con cero automático` : "") +
    `. Descargadas el ${fechaLegibleNotas(guardado.obtenido_en)}.`;
  resumenNotas.classList.remove("oculto");
  contenedorTablaNotas.classList.remove("oculto");
  // El diálogo es largo: sin esto la tabla aparece fuera de la vista y
  // parece que "Ver" no hubiera hecho nada.
  resumenNotas.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function abrirDialogoNotas() {
  campoCursoNotas.innerHTML = "";
  // Aquí sí se listan todos los cursos activos: no hace falta que tengan
  // fechas configuradas (ver actualizarBloqueoNotas).
  for (const curso of cursosObtenidos) {
    const opcion = document.createElement("option");
    opcion.value = curso.codigo;
    opcion.textContent = etiquetaCurso(curso);
    campoCursoNotas.appendChild(opcion);
  }

  mensajeNotas.textContent = "";
  dialogoNotas.showModal();
  cargarNotasGuardadasDelCurso();
}

botonObtenerNotas.addEventListener("click", abrirDialogoNotas);
// Cambiar de curso no consulta Blackboard: solo muestra lo que ya estaba
// guardado de ese otro curso.
campoCursoNotas.addEventListener("change", () => {
  mensajeNotas.textContent = "";
  cargarNotasGuardadasDelCurso();
});
botonBuscarTiposNotas.addEventListener("click", buscarTiposNotaEnBlackboard);
botonCerrarNotas.addEventListener("click", () => dialogoNotas.close());
