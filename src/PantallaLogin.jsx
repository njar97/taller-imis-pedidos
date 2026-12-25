// Pantalla de entrada: correo + código de 6 números que llega por correo.
//
// Pasos:
//   1. escribe el correo → se manda el código (antes se comprueba que el
//      correo esté autorizado)
//   2. escribe el código → se abre la sesión con su rol y sus módulos
//   3. (opcional) se ofrece entrar con huella la próxima vez
//   4. administrador → entra directo
//      operario con 1 módulo → entra a ese módulo
//      operario con varios → elige en cuál va a trabajar
//
// Si el aparato tiene una sesión guardada pero al abrir no hubo señal para
// comprobar al usuario (prop `sinConexion`), no se le pide otro código: se le
// avisa y se le deja reintentar.

import { TALLER } from "./lib/constants.js";
import { pushToast } from "./lib/feedback.js";
import { pedirMagicLink, verificarCodigo } from "./lib/auth.js";
import { buscarInvitacionPorToken } from "./lib/invitaciones.js";
import { soportaHuella, huellaActivada, activarHuella } from "./lib/biometria.js";

import { useState, useEffect } from "react";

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

// Marco común de los cuatro pasos: franja con el nombre del taller arriba y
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
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [paso, setPaso] = useState("email"); // "email" | "codigo" | "huella" | "modulo"
  const [sesionUser, setSesionUser] = useState(null);
  // Adónde seguir después del paso "huella" (oferta al entrar):
  // { rol, nombre, email } o { modulo:true, nombre, email }
  const [destinoPostLogin, setDestinoPostLogin] = useState(null);
  const [activandoHuella, setActivandoHuella] = useState(false);
  // El código era bueno pero se fue la señal antes de terminar de entrar.
  const [cortadoSinSenal, setCortadoSinSenal] = useState("");

  // Si la URL tiene ?invite=TOKEN, se arranca en el flujo de invitación.
  const [invitacionToken] = useState(() => leerInviteDeURL());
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

  async function enviarCodigo() {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      pushToast("Ese correo no está bien escrito. Revíselo.", "error");
      return;
    }
    setEnviando(true);
    const res = await pedirMagicLink(e, { invitacionToken });
    setEnviando(false);
    if (res.ok) {
      try { localStorage.setItem(ULTIMO_EMAIL_KEY, e); } catch {}
      setCodigo("");
      setPaso("codigo");
      pushToast("Código enviado a " + e, "success", 5000);
    } else {
      pushToast(res.error || "No se pudo enviar el código. Intente de nuevo.", "error", 6000);
    }
  }

  async function entrarConCodigo() {
    if (!codigo.trim()) {
      pushToast("Escriba el código que le llegó al correo.", "error");
      return;
    }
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
      pushToast(res.error || "Código incorrecto.", "error", 5000);
      return;
    }
    // Se quita el ?invite= de la URL una vez usada la invitación.
    if (invitacionToken) limpiarInviteDeURL();
    const u = res.sesion.user;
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
    // ofrece activarla antes de entrar (opcional, se puede saltar).
    if (!huellaActivada() && (await soportaHuella())) {
      setDestinoPostLogin(destino);
      setPaso("huella");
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
      pushToast("Huella activada 👆 La próxima vez entra sin código", "success", 5000);
    } else if (!r.cancelado) {
      pushToast("No se pudo activar la huella: " + (r.error || ""), "error", 5000);
    }
    // Con o sin huella, se sigue al destino (si canceló, entra igual).
    irADestino(destinoPostLogin);
  }

  // PASO 3 (opcional): ofrecer entrar con huella
  if (paso === "huella") {
    return (
      <Marco>
        <div className="ti-acceso-tarjeta" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 54, lineHeight: 1, marginBottom: 10 }} aria-hidden="true">👆</div>
          <h2>¿Entrar con huella la próxima vez?</h2>
          <p>
            Active el sensor de este teléfono y la próxima vez entra con un
            toque, sin esperar el código por correo.
          </p>
          <button type="button" className="ti-btn verde bloque" onClick={aceptarHuella} disabled={activandoHuella}>
            {activandoHuella ? "⏳ Esperando el sensor…" : "👆 Activar huella"}
          </button>
          <button
            type="button"
            className="ti-btn fantasma bloque"
            style={{ marginTop: 8 }}
            onClick={() => irADestino(destinoPostLogin)}
          >
            Ahora no
          </button>
        </div>
      </Marco>
    );
  }

  // PASO 4: elegir módulo (operarios con varios módulos)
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

  // PASO 2: escribir el código
  if (paso === "codigo") {
    return (
      <Marco pie="El código vence en 5 minutos. Si no llega, revise la carpeta de correo no deseado.">
        {cortadoSinSenal && <AvisoSinConexion texto={cortadoSinSenal} />}
        <div className="ti-acceso-tarjeta">
          <h2>Escriba el código</h2>
          <p>
            Le enviamos un código de 6 números a <b style={{ color: "var(--texto)", overflowWrap: "anywhere" }}>{email}</b>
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
            onKeyDown={e => e.key === "Enter" && codigo.length >= 6 && entrarConCodigo()}
            autoFocus
          />
          <button
            type="button"
            className="ti-btn verde bloque"
            onClick={entrarConCodigo}
            disabled={verificando || codigo.length < 6}
          >
            {verificando ? "⏳ Comprobando…" : "Entrar"}
          </button>
          <button
            type="button"
            className="ti-btn bloque"
            style={{ marginTop: 10 }}
            onClick={enviarCodigo}
            disabled={enviando || verificando}
          >
            {enviando ? "Enviando…" : "No me llegó: enviar otro código"}
          </button>
          <button
            type="button"
            className="ti-btn fantasma bloque"
            style={{ marginTop: 4 }}
            onClick={() => { setPaso("email"); setCodigo(""); setCortadoSinSenal(""); }}
          >
            ← Usar otro correo
          </button>
        </div>
      </Marco>
    );
  }

  // PASO 1: pedir el correo.
  // Con invitación se muestra un aviso especial y se comprueba que la
  // invitación sirva antes de dejar escribir el correo.
  const conInvitacion = !!invitacionToken;
  const invitacionValida = conInvitacion && invitacion && !invitacionError;
  const invitacionMala = conInvitacion && invitacionError;

  return (
    <Marco pie="Solo entran los correos que el administrador autorizó.">
      {sinConexion && (
        <AvisoSinConexion texto="No hay conexión para comprobar su usuario. Su sesión sigue guardada en este teléfono: cuando vuelva la señal, toque «Reintentar» y entra sin pedir otro código." />
      )}

      {invitacionMala && (
        <div className="ti-aviso peligro" style={{ marginBottom: 12, alignItems: "flex-start" }}>
          <span className="ico" aria-hidden="true">⚠️</span>
          <div style={{ fontSize: 15, lineHeight: 1.45 }}>
            <b>La invitación no sirve.</b> {invitacionError}
            <div style={{ marginTop: 6 }}>
              Pídale al administrador un enlace nuevo, o entre con un correo que ya esté autorizado.
            </div>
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

      <div
        className="ti-acceso-tarjeta"
        style={invitacionMala ? { opacity: 0.45, pointerEvents: "none" } : undefined}
      >
        <h2>{conInvitacion ? "Aceptar la invitación" : "Entrar"}</h2>
        <p>Escriba su correo y le mandamos un código de 6 números para entrar.</p>
        <input
          className="ti-acceso-campo"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          placeholder="su-correo@ejemplo.com"
          aria-label="Correo"
          onChange={e => setEmail(e.target.value)}
          onKeyDown={e => e.key === "Enter" && enviarCodigo()}
          autoFocus={!sinConexion}
        />
        <button type="button" className="ti-btn primario bloque" onClick={enviarCodigo} disabled={enviando}>
          {enviando ? "Enviando el código…" : "Enviar código"}
        </button>
      </div>
    </Marco>
  );
}
