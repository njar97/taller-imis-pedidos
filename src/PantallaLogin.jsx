// Pantalla de entrada: correo + contraseña, en una sola pantalla.
//
// El código de 6 números por correo solo se usa cuando no hay contraseña: la
// olvidó, es su primera vez o viene con una invitación. Con el código entra y
// ahí mismo crea la contraseña.
//
// Pasos:
//   "entrar" → correo + contraseña (lo de todos los días)
//   "correo" → solo con invitación: escribe su correo y se le manda el código
//   "codigo" → escribe el código que le llegó
//   "clave"  → crea la contraseña nueva (se puede saltar)
//   "huella" → (opcional) ofrece entrar con huella; si dice que no, no insiste
//   "modulo" → operario con varios módulos: elige en cuál va a trabajar
//
// Si el aparato tiene una sesión guardada pero al abrir no hubo señal para
// comprobar al usuario (prop `sinConexion`), se le avisa y se le deja
// reintentar sin escribir nada otra vez.

import { TALLER } from "./lib/constants.js";
import { pushToast } from "./lib/feedback.js";
import { entrarConClave, pedirMagicLink, verificarCodigo, cambiarClave } from "./lib/auth.js";
import { buscarInvitacionPorToken } from "./lib/invitaciones.js";
import { soportaHuella, huellaActivada, activarHuella } from "./lib/biometria.js";
import { subscribirseUpdate, aplicarUpdate } from "./lib/sw.js";

import { useState, useEffect, useRef } from "react";

function leerInviteDeURL() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("invite");
  } catch { return null; }
}

function limpiarInviteDeURL() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("invite");
    window.history.replaceState({}, document.title, url.toString());
  } catch {}
}

const MODULOS = [
  { id: "pedidos",  icon: "✂️", label: "Costura / Confección", desc: "Pedidos de prendas y arreglos" },
  { id: "bordados", icon: "🪡", label: "Bordados",             desc: "Pedidos de bordado" },
  { id: "cuellos",  icon: "🧶", label: "Cuellos y tejidos",    desc: "Pedidos de tejido de cuellos" },
];

const NOMBRE_MODULO = { pedidos: "Confección", bordados: "Bordados", cuellos: "Cuellos" };

const ULTIMO_EMAIL_KEY = "TALLER_ULTIMO_EMAIL";
const HUELLA_NO_KEY = "TALLER_HUELLA_AHORA_NO"; // ya dijo que no: no se insiste
const CLAVE_MINIMA = 6; // igual que en la app de uniformes

const correoBien = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
// En el teléfono no se abre el teclado solo: tapa la mitad de la pantalla.
const enfocarSolo = () => {
  try { return window.matchMedia("(min-width: 768px)").matches; } catch { return false; }
};

// Le pide al navegador que ofrezca guardar la contraseña (el «¿Guardar
// contraseña?» de Chrome). Como la app entra sin cambiar de página, el
// navegador no siempre se da cuenta solo. Donde no existe esto (iPhone), igual
// lo ofrece por los nombres de las cajas.
function ofrecerGuardarClave(email, clave, nombre) {
  try {
    if (!("PasswordCredential" in window)) return;
    const cred = new window.PasswordCredential({ id: email, password: clave, name: nombre || email });
    navigator.credentials.store(cred).catch(() => {});
  } catch {}
}

// Lo que hay de verdad en la caja al tocar el botón: cuando el teléfono llena
// los datos solo, la app no siempre se entera por el camino normal.
const delFormulario = (ev, nombre, respaldo) => {
  try { return String(new FormData(ev.currentTarget).get(nombre) ?? respaldo); } catch { return respaldo; }
};

// Marco común de todos los pasos: franja con el nombre del taller arriba y
// la tarjeta del paso debajo.
function Marco({ children, pie }) {
  return (
    <div className="ti-acceso">
      <div className="ti-acceso-cab">
        <div className="marca" aria-hidden="true">TI</div>
        <div className="nombre">{TALLER}</div>
        <div className="sub">Pedidos del taller</div>
      </div>
      <div className="ti-acceso-cuerpo">
        {children}
        {pie && <div className="ti-acceso-pie">{pie}</div>}
      </div>
    </div>
  );
}

// Mientras se comprueba la sesión guardada. Antes se veía la pantalla de
// entrada un momento aunque la persona ya estuviera adentro.
export function EntrandoEspera() {
  return (
    <Marco>
      <div className="ti-acceso-tarjeta" role="status" style={{ textAlign: "center", padding: "34px 18px", fontSize: 18, fontWeight: 700, color: "var(--texto-2)" }}>
        Entrando…
      </div>
    </Marco>
  );
}

// Caja de contraseña con botón para verla (en el teléfono es fácil equivocarse).
function CampoClave({ value, onChange, nueva = false, etiqueta, ...resto }) {
  const [ver, setVer] = useState(false);
  return (
    <label className="ti-acceso-rotulo">
      {etiqueta}
      <span className="ti-acceso-clave">
        <input
          className="ti-acceso-campo"
          type={ver ? "text" : "password"}
          name={nueva ? "new-password" : "password"}
          autoComplete={nueva ? "new-password" : "current-password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={e => onChange(e.target.value)}
          {...resto}
        />
        <button type="button" onClick={() => setVer(v => !v)} aria-pressed={ver}>
          {ver ? "Ocultar" : "Mostrar"}
        </button>
      </span>
    </label>
  );
}

function AvisoSinConexion({ texto }) {
  return (
    <div className="ti-aviso alerta" style={{ marginBottom: 12, alignItems: "flex-start" }}>
      <span className="ico" aria-hidden="true">📶</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15.5, lineHeight: 1.45 }}>{texto}</div>
        <button
          type="button"
          className="ti-btn chico"
          style={{ marginTop: 10 }}
          onClick={() => window.location.reload()}
        >
          🔄 Reintentar
        </button>
      </div>
    </div>
  );
}

export default function PantallaLogin({ onLogin, sinConexion = false }) {
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem(ULTIMO_EMAIL_KEY) || ""; } catch { return ""; }
  });
  const [clave, setClave] = useState("");
  const [claveNueva, setClaveNueva] = useState("");
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  // Lo que salió mal, a la vista dentro de la tarjeta (un aviso que se va solo
  // no alcanza a leerse con el teclado abierto).
  const [error, setError] = useState("");
  const [sesionUser, setSesionUser] = useState(null);
  // Adónde seguir después del paso "huella" (oferta al entrar):
  // { rol, nombre, email } o { modulo:true, nombre, email }
  const [destinoPostLogin, setDestinoPostLogin] = useState(null);
  const [activandoHuella, setActivandoHuella] = useState(false);
  // El código era bueno pero se fue la señal antes de terminar de entrar.
  const [cortadoSinSenal, setCortadoSinSenal] = useState("");

  // Si la URL tiene ?invite=TOKEN, se arranca en el flujo de invitación.
  const [invitacionToken] = useState(() => leerInviteDeURL());
  const [paso, setPaso] = useState(() => (invitacionToken ? "correo" : "entrar"));
  const [invitacion, setInvitacion] = useState(null); // datos cargados de la BD
  const [invitacionError, setInvitacionError] = useState(null);

  useEffect(() => {
    if (!invitacionToken) return;
    (async () => {
      const r = await buscarInvitacionPorToken(invitacionToken);
      if (r.ok) setInvitacion(r.invitacion);
      else setInvitacionError(r.error || "La invitación no es válida.");
    })();
  }, [invitacionToken]);

  // Versión nueva de la app esperando: aquí no hay nada a medias, así que se
  // pone sola (adentro se avisa y la persona decide). Si ya está escribiendo la
  // contraseña o va por el código, se espera.
  const aMedias = useRef(false);
  aMedias.current = !(paso === "entrar" || paso === "correo") || !!clave || verificando || enviando;
  useEffect(() => subscribirseUpdate(hay => { if (hay && !aMedias.current) aplicarUpdate(); }), []);

  function irA(p) { setError(""); setPaso(p); }

  async function entrar(ev) {
    ev.preventDefault();
    const e = delFormulario(ev, "username", email).trim().toLowerCase();
    const laClave = delFormulario(ev, "password", clave);
    if (!correoBien(e)) { setError(e ? "Ese correo no está bien escrito. Revíselo." : "Escriba su correo."); return; }
    if (!laClave) { setError("Escriba su contraseña."); return; }
    setEmail(e);
    setError("");
    setVerificando(true);
    const res = await entrarConClave(e, laClave);
    setVerificando(false);
    if (!res.ok) {
      if (res.sinConexion) setCortadoSinSenal(res.error);
      else setError(res.error || "No se pudo entrar. Intente de nuevo.");
      return;
    }
    try { localStorage.setItem(ULTIMO_EMAIL_KEY, e); } catch {}
    ofrecerGuardarClave(e, laClave, res.sesion.user.nombre);
    seguirAdentro(res.sesion.user);
  }

  async function enviarCodigo(ev) {
    ev?.preventDefault();
    const e = email.trim().toLowerCase();
    if (!correoBien(e)) {
      setError(e ? "Ese correo no está bien escrito. Revíselo." : "Escriba primero su correo y toque de nuevo «Olvidé mi contraseña».");
      return;
    }
    setError("");
    setEnviando(true);
    const res = await pedirMagicLink(e, { invitacionToken });
    setEnviando(false);
    if (res.ok) {
      try { localStorage.setItem(ULTIMO_EMAIL_KEY, e); } catch {}
      setCodigo("");
      irA("codigo");
      pushToast("Código enviado a " + e, "success", 5000);
    } else {
      setError(res.error || "No se pudo enviar el código. Intente de nuevo.");
    }
  }

  async function entrarConCodigo(ev) {
    ev?.preventDefault();
    if (codigo.length < 6) { setError("Escriba los 6 números que le llegaron al correo."); return; }
    setError("");
    setVerificando(true);
    const res = await verificarCodigo(email, codigo, { invitacionToken });
    setVerificando(false);
    if (!res.ok) {
      if (res.sinConexion) {
        // La sesión quedó guardada: al reintentar, la app termina de entrar.
        if (invitacionToken) limpiarInviteDeURL();
        setCortadoSinSenal(res.error);
        return;
      }
      setError(res.error || "Código incorrecto.");
      return;
    }
    // Se quita el ?invite= de la URL una vez usada la invitación.
    if (invitacionToken) limpiarInviteDeURL();
    setSesionUser(res.sesion.user);
    setClaveNueva("");
    irA("clave");
  }

  async function guardarClave(ev) {
    ev.preventDefault();
    const laNueva = delFormulario(ev, "new-password", claveNueva);
    if (laNueva.length < CLAVE_MINIMA) {
      setError(`La contraseña debe tener al menos ${CLAVE_MINIMA} letras o números.`);
      return;
    }
    setError("");
    setVerificando(true);
    const r = await cambiarClave(laNueva);
    setVerificando(false);
    if (!r.ok) { setError(r.error || "No se pudo guardar la contraseña. Intente de nuevo."); return; }
    ofrecerGuardarClave(email.trim().toLowerCase(), laNueva, sesionUser?.nombre);
    pushToast("Contraseña guardada ✓ La próxima vez entra con ella", "success", 5000);
    seguirAdentro(sesionUser);
  }

  // Ya está comprobado quién es: adónde va según su rol y sus módulos.
  async function seguirAdentro(u) {
    let destino;
    if (u.rol === "admin") {
      destino = { rol: "admin", nombre: u.nombre, email: u.email };
    } else {
      const mods = Array.isArray(u.modulos) && u.modulos.length > 0 ? u.modulos : MODULOS.map(m => m.id);
      if (mods.length === 1) {
        destino = { rol: "operario_" + mods[0], nombre: u.nombre, email: u.email };
      } else {
        setSesionUser({ ...u, modulosPermitidos: mods });
        destino = { modulo: true, nombre: u.nombre, email: u.email };
      }
    }
    // Si el aparato tiene sensor y todavía no hay huella registrada, se
    // ofrece una vez. Si dice que no, queda en «Más» para cuando quiera.
    let yaDijoQueNo = false;
    try { yaDijoQueNo = localStorage.getItem(HUELLA_NO_KEY) === "1"; } catch {}
    if (!huellaActivada() && !yaDijoQueNo && (await soportaHuella())) {
      setDestinoPostLogin(destino);
      irA("huella");
      return;
    }
    irADestino(destino);
  }

  function irADestino(d) {
    if (d.modulo) { setPaso("modulo"); return; }
    pushToast(`Bienvenido${d.nombre ? ", " + d.nombre.split(" ")[0] : ""}`, "success");
    onLogin(d.rol);
  }

  async function aceptarHuella() {
    setActivandoHuella(true);
    const r = await activarHuella(destinoPostLogin?.email || email.trim().toLowerCase());
    setActivandoHuella(false);
    if (r.ok) {
      pushToast("Huella activada 👆 La próxima vez entra con un toque", "success", 5000);
    } else if (!r.cancelado) {
      pushToast("No se pudo activar la huella: " + (r.error || ""), "error", 5000);
    }
    // Con o sin huella, se sigue al destino (si canceló, entra igual).
    irADestino(destinoPostLogin);
  }

  function huellaAhoraNo() {
    try { localStorage.setItem(HUELLA_NO_KEY, "1"); } catch {}
    irADestino(destinoPostLogin);
  }

  const avisoError = error && (
    <div className="ti-aviso peligro" role="alert" style={{ marginBottom: 12, fontSize: 15.5, lineHeight: 1.4 }}>{error}</div>
  );

  // OPCIONAL: ofrecer entrar con huella
  if (paso === "huella") {
    return (
      <Marco>
        <div className="ti-acceso-tarjeta" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 54, lineHeight: 1, marginBottom: 10 }} aria-hidden="true">👆</div>
          <h2>¿Entrar con huella la próxima vez?</h2>
          <p>
            Active el sensor de este teléfono y la próxima vez entra con un
            toque, sin escribir la contraseña.
          </p>
          <button type="button" className="ti-btn verde bloque" onClick={aceptarHuella} disabled={activandoHuella}>
            {activandoHuella ? "⏳ Esperando el sensor…" : "👆 Activar huella"}
          </button>
          <button
            type="button"
            className="ti-btn fantasma bloque"
            style={{ marginTop: 8 }}
            onClick={huellaAhoraNo}
          >
            Ahora no
          </button>
        </div>
      </Marco>
    );
  }

  // Elegir módulo (operarios con varios módulos)
  if (paso === "modulo") {
    const permitidos = MODULOS.filter(m => sesionUser?.modulosPermitidos?.includes(m.id));
    return (
      <Marco>
        <div className="ti-acceso-tarjeta">
          <h2>Hola{sesionUser?.nombre ? " " + sesionUser.nombre.split(" ")[0] : ""}</h2>
          <p>¿En qué va a trabajar hoy?</p>
          {permitidos.map(m => (
            <button
              key={m.id}
              type="button"
              className="ti-acceso-modulo"
              onClick={() => onLogin("operario_" + m.id)}
            >
              <span className="ico" aria-hidden="true">{m.icon}</span>
              <span style={{ minWidth: 0 }}>
                <span className="t">{m.label}</span>
                <span className="s">{m.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </Marco>
    );
  }

  // CREAR LA CONTRASEÑA (después del código)
  if (paso === "clave") {
    return (
      <Marco pie="Si también usa la app de uniformes, la contraseña es la misma en las dos.">
        <form className="ti-acceso-tarjeta" onSubmit={guardarClave}>
          <h2>Cree su contraseña</h2>
          <p>Con ella entra la próxima vez. Al menos {CLAVE_MINIMA} letras o números.</p>
          {/* Para que el teléfono ofrezca guardarla con el correo correcto. */}
          <input type="text" name="username" autoComplete="username" value={email.trim().toLowerCase()} readOnly hidden />
          <CampoClave etiqueta="Contraseña nueva" nueva value={claveNueva} onChange={setClaveNueva} autoFocus />
          {avisoError}
          <button type="submit" className="ti-btn primario bloque" disabled={verificando}>
            {verificando ? "Guardando…" : "Guardar y entrar"}
          </button>
          <button
            type="button"
            className="ti-btn fantasma bloque"
            style={{ marginTop: 6 }}
            onClick={() => seguirAdentro(sesionUser)}
            disabled={verificando}
          >
            Entrar sin cambiarla
          </button>
        </form>
      </Marco>
    );
  }

  // ESCRIBIR EL CÓDIGO
  if (paso === "codigo") {
    return (
      <Marco pie="Si no llega, revise la carpeta de correo no deseado.">
        {cortadoSinSenal && <AvisoSinConexion texto={cortadoSinSenal} />}
        <form className="ti-acceso-tarjeta" onSubmit={entrarConCodigo}>
          <h2>Escriba el código</h2>
          <p>
            Le enviamos 6 números a <b style={{ color: "var(--texto)", overflowWrap: "anywhere" }}>{email}</b>
          </p>
          <input
            className="ti-acceso-campo codigo"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={8}
            value={codigo}
            placeholder="000000"
            aria-label="Código de 6 números"
            onChange={e => setCodigo(e.target.value.replace(/\D/g, ""))}
            autoFocus
          />
          {avisoError}
          <button type="submit" className="ti-btn primario bloque" disabled={verificando || codigo.length < 6}>
            {verificando ? "Comprobando…" : "Seguir"}
          </button>
          <div className="ti-acceso-enlaces">
            <button type="button" onClick={enviarCodigo} disabled={enviando || verificando}>
              {enviando ? "Enviando…" : "Enviar otro código"}
            </button>
            <button type="button" onClick={() => { setCodigo(""); setCortadoSinSenal(""); irA(invitacionToken ? "correo" : "entrar"); }}>
              ← Volver
            </button>
          </div>
        </form>
      </Marco>
    );
  }

  // ENTRAR: correo + contraseña
  if (paso === "entrar") {
    return (
      <Marco pie="Es la misma contraseña de la app de uniformes.">
        {(sinConexion || cortadoSinSenal) && (
          <AvisoSinConexion texto={cortadoSinSenal || "No hay conexión para comprobar su usuario. Su sesión sigue guardada en este teléfono: cuando vuelva la señal, toque «Reintentar» y entra sin escribir nada."} />
        )}
        <form className="ti-acceso-tarjeta" onSubmit={entrar}>
          <label className="ti-acceso-rotulo">
            Correo
            <input
              className="ti-acceso-campo"
              type="email"
              name="username"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoFocus={!sinConexion && !email && enfocarSolo()}
            />
          </label>
          <CampoClave
            etiqueta="Contraseña"
            value={clave}
            onChange={setClave}
            autoFocus={!sinConexion && !!email && enfocarSolo()}
          />
          {avisoError}
          <button type="submit" className="ti-btn primario bloque" disabled={verificando || enviando}>
            {verificando ? "Entrando…" : "Entrar"}
          </button>
          <div className="ti-acceso-enlaces">
            <button type="button" onClick={enviarCodigo} disabled={enviando || verificando}>
              {enviando ? "Enviando un código a su correo…" : "Olvidé mi contraseña"}
            </button>
          </div>
        </form>
      </Marco>
    );
  }

  // INVITACIÓN: pedir el correo.
  // Se muestra un aviso especial y se comprueba que la invitación sirva antes
  // de dejar escribir el correo.
  const invitacionValida = invitacion && !invitacionError;
  const invitacionMala = !!invitacionError;

  return (
    <Marco>
      {invitacionMala && (
        <div className="ti-aviso peligro" style={{ marginBottom: 12, alignItems: "flex-start" }}>
          <span className="ico" aria-hidden="true">⚠️</span>
          <div style={{ fontSize: 15, lineHeight: 1.45 }}>
            <b>La invitación no sirve.</b> {invitacionError}
            <div style={{ marginTop: 6 }}>
              Pídale al administrador un enlace nuevo. Si ya tiene contraseña, entre con ella.
            </div>
            <button
              type="button"
              className="ti-btn chico"
              style={{ marginTop: 10 }}
              onClick={() => { limpiarInviteDeURL(); window.location.reload(); }}
            >
              Entrar con contraseña
            </button>
          </div>
        </div>
      )}

      {invitacionValida && (
        <div className="ti-aviso ok" style={{ marginBottom: 12, alignItems: "flex-start" }}>
          <span className="ico" aria-hidden="true">🎉</span>
          <div style={{ fontSize: 15, lineHeight: 1.45 }}>
            <b>Lo invitaron a {TALLER}.</b> Al entrar queda registrado como{" "}
            <b>{invitacion.rol === "admin" ? "Administrador" : "Operario"}</b>
            {invitacion.modulos && invitacion.modulos.length > 0
              ? ` con acceso a ${invitacion.modulos.map(m => NOMBRE_MODULO[m] || m).join(", ")}`
              : ""}.
          </div>
        </div>
      )}

      {!invitacionMala && (
        <form className="ti-acceso-tarjeta" onSubmit={enviarCodigo}>
          <h2>Aceptar la invitación</h2>
          <p>Escriba su correo. Le mandamos un código y con él crea su contraseña.</p>
          <input
            className="ti-acceso-campo"
            type="email"
            name="username"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            value={email}
            placeholder="su-correo@ejemplo.com"
            aria-label="Correo"
            onChange={e => setEmail(e.target.value)}
          />
          {avisoError}
          <button type="submit" className="ti-btn primario bloque" disabled={enviando}>
            {enviando ? "Enviando el código…" : "Enviar código"}
          </button>
        </form>
      )}
    </Marco>
  );
}
