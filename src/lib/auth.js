// Wrapper liviano de Supabase Auth. No dependemos del SDK completo
// porque la app no usa @supabase/supabase-js — fetch directo a los
// endpoints GoTrue.
//
// Flujo de todos los días (desde el 25-dic-2026):
//   1. correo + contraseña → /auth/v1/token?grant_type=password
//   2. validamos contra taller_usuarios (whitelist). Si no está o
//      activo=false, cerramos sesion y devolvemos { ok:false }.
//   3. guardamos sesion + user (con rol/modulos) en localStorage.
//
// El código de 6 números por correo queda para cuando no hay contraseña:
// la olvidó, es su primera vez o viene con una invitación. Con el código entra
// y ahí mismo crea la contraseña (cambiarClave).
//
// OJO: el proyecto de Supabase es compartido con la app de uniformes
// (taller-imis). La cuenta es UNA: la contraseña es la misma en las dos apps, y
// cerrar sesión aquí no debe cerrar la de allá (por eso scope=local).
//
// Almacenamiento: sesion en localStorage (access_token + refresh_token).

import { consultarUsuarioPorEmail, marcarUltimoLogin } from "./usuarios.js";
import { recordarUsuarioValidado, olvidarUsuarioValidado } from "./sesionLocal.js";

const SUPA_URL = "https://kszdievqesveluzcnzsh.supabase.co";
const SUPA_ANON = "sb_publishable_XCwHC4aEI6g4_AFXLXbzIg_QpUL_FpX";
const SESION_KEY = "TALLER_AUTH_SESION";
const BASE_HEADERS = {
  apikey: SUPA_ANON,
  "Content-Type": "application/json",
};

// ── Persistencia ────────────────────────────────────────

function leerSesion() {
  try {
    const s = localStorage.getItem(SESION_KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

function guardarSesion(s) {
  try { localStorage.setItem(SESION_KEY, JSON.stringify(s)); } catch {}
}

function limpiarSesion() {
  try { localStorage.removeItem(SESION_KEY); } catch {}
  olvidarUsuarioValidado();
}

const SIN_CONEXION = "No hay conexión. Revise la señal e intente de nuevo.";

// ── API pública ─────────────────────────────────────────

// Envía el código OTP al email. Devuelve true si el endpoint respondió
// OK (NO significa que el user lo haya pegado, solo que el correo salió).
// Antes de pedirlo, validamos que el email esté en la whitelist —
// salvo que venga una invitacionToken valida, en cuyo caso el email
// puede ser nuevo (la invitacion lo autoriza).
export async function pedirMagicLink(email, options = {}) {
  const e = email.trim().toLowerCase();
  const { invitacionToken } = options;
  if (invitacionToken) {
    const { buscarInvitacionPorToken } = await import("./invitaciones.js");
    const r = await buscarInvitacionPorToken(invitacionToken);
    if (!r.ok) {
      return { ok: false, error: "La invitación no sirve. " + (r.error || "") };
    }
  } else {
    // Sin señal no se puede saber si está autorizado: se dice eso, no que
    // "no está autorizado" (antes confundía).
    const c = await consultarUsuarioPorEmail(e);
    if (!c.ok) return { ok: false, error: SIN_CONEXION };
    if (!c.usuario || !c.usuario.activo) {
      return { ok: false, error: "Ese correo no está autorizado. Pídale al administrador que lo agregue." };
    }
  }
  const path = window.location.pathname.endsWith("/")
    ? window.location.pathname
    : window.location.pathname + "/";
  const redirectTo = window.location.origin + path;
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/otp`, {
      method: "POST",
      headers: BASE_HEADERS,
      body: JSON.stringify({
        email: e,
        options: { email_redirect_to: redirectTo },
        create_user: true,
      }),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      console.warn("pedirMagicLink:", r.status, txt);
      // El servidor contesta en inglés y en JSON: se pasa a una frase clara.
      let crudo = txt;
      try {
        const j = JSON.parse(txt);
        crudo = [j.error_code, j.code, j.msg, j.error_description, j.message].filter(Boolean).join(" ");
      } catch {}
      return { ok: false, error: traducirErrorAuth(crudo || `HTTP ${r.status}`) || "No se pudo enviar el código. Intente de nuevo." };
    }
    return { ok: true };
  } catch (e) {
    console.warn("pedirMagicLink falló:", e?.message || e);
    return { ok: false, error: SIN_CONEXION };
  }
}

// Verifica el código de 6 dígitos que el user pegó. Como el OTP fue
// solicitado vía /auth/v1/otp (flujo magic-link), el tipo correcto
// para verify es "magiclink" — antes lo teníamos como "email" lo que
// hacía que /verify devolviera error silencioso y el user no avanzara.
export async function verificarCodigo(email, token, options = {}) {
  const emailL = email.trim().toLowerCase();
  const tokenL = String(token || "").trim();
  const { invitacionToken } = options;
  // Probamos en orden ambos tipos válidos: 'email' (OTP de signup) y
  // 'magiclink' (OTP que viene con el magic link). Supabase requiere
  // uno específico según cómo se solicitó el código.
  let ultimoError = null;
  for (const type of ["email", "magiclink"]) {
    try {
      const r = await fetch(`${SUPA_URL}/auth/v1/verify`, {
        method: "POST",
        headers: BASE_HEADERS,
        body: JSON.stringify({ email: emailL, token: tokenL, type }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        ultimoError = data?.error_description || data?.msg || data?.message || `HTTP ${r.status}`;
        console.warn(`verify(${type}) HTTP ${r.status}:`, data);
      }
      if (r.ok && data?.access_token) {
        // Si viene con invitacionToken, la consumimos: crea/activa al
        // usuario en taller_usuarios con el rol/modulos de la invitacion.
        if (invitacionToken) {
          const { aceptarInvitacion } = await import("./invitaciones.js");
          const acept = await aceptarInvitacion(invitacionToken, emailL);
          if (!acept.ok) {
            return { ok: false, error: acept.error || "La invitación no es válida." };
          }
        }
        // Para invitados recien aceptados ya quedaron en la tabla via
        // aceptarInvitacion.
        return await terminarEntrada(data, emailL);
      }
    } catch (e) {
      console.warn(`verificarCodigo(${type}) falló:`, e?.message || e);
    }
  }
  return {
    ok: false,
    error: traducirErrorAuth(ultimoError) || "El código no es válido o ya venció. Pida uno nuevo.",
  };
}

// Entrada de todos los días: correo + contraseña.
export async function entrarConClave(email, clave) {
  const emailL = String(email || "").trim().toLowerCase();
  let r, data;
  try {
    r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: BASE_HEADERS,
      // La contraseña va tal cual: un espacio puede ser parte de ella.
      body: JSON.stringify({ email: emailL, password: String(clave || "") }),
    });
    data = await r.json().catch(() => ({}));
  } catch (e) {
    console.warn("entrarConClave falló:", e?.message || e);
    return { ok: false, error: SIN_CONEXION };
  }
  if (!r.ok || !data?.access_token) {
    return { ok: false, error: traducirErrorAuth(textoError(data) || `HTTP ${r.status}`) };
  }
  return await terminarEntrada(data, emailL);
}

// Crea o cambia la contraseña de quien ya entró (con el código del correo).
// Devuelve { ok:true } o { ok:false, error }.
export async function cambiarClave(clave) {
  const s = await sesionActualConRefresh();
  if (!s?.access_token) {
    return { ok: false, error: "Pasó mucho tiempo. Pida otro código para cambiar la contraseña." };
  }
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/user`, {
      method: "PUT",
      headers: { ...BASE_HEADERS, Authorization: `Bearer ${s.access_token}` },
      body: JSON.stringify({ password: String(clave || "") }),
    });
    if (r.ok) return { ok: true };
    const crudo = textoError(await r.json().catch(() => ({})));
    // Escribió la misma que ya tenía: no hay nada que cambiar y sí la sabe.
    if (/same_password|different from the old/i.test(crudo)) return { ok: true, igual: true };
    return { ok: false, error: traducirErrorAuth(crudo || `HTTP ${r.status}`) };
  } catch (e) {
    console.warn("cambiarClave falló:", e?.message || e);
    return { ok: false, error: SIN_CONEXION };
  }
}

// Último tramo de toda entrada (contraseña o código): el servidor ya dijo que
// es la persona; falta ver que esté autorizada en ESTA app y guardar la sesión.
async function terminarEntrada(data, emailL) {
  const sesion = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    token_type: data.token_type || "bearer",
    user: { id: data.user?.id, email: emailL },
  };
  const c = await consultarUsuarioPorEmail(emailL);
  if (!c.ok) {
    // Se fue la señal antes de terminar. Se guarda la sesión: al reintentar,
    // la app termina de comprobar al usuario sin pedirle nada otra vez.
    guardarSesion(sesion);
    return {
      ok: false,
      sinConexion: true,
      error: "Sus datos son correctos, pero se fue la señal antes de terminar. Toque «Reintentar» cuando vuelva.",
    };
  }
  const wl = c.usuario;
  if (!wl || !wl.activo) {
    await cerrarEnServidor(data.access_token);
    return { ok: false, error: "Ese correo no está autorizado. Pídale al administrador que lo agregue." };
  }
  sesion.user = { ...sesion.user, nombre: wl.nombre, rol: wl.rol, modulos: wl.modulos || null };
  guardarSesion(sesion);
  recordarUsuarioValidado(sesion.user);
  marcarUltimoLogin(emailL);
  return { ok: true, sesion };
}

// Cierra SOLO esta sesión. Sin scope=local el servidor cierra todas las de la
// cuenta: salir de aquí sacaba también de la app de uniformes y de los demás
// aparatos.
async function cerrarEnServidor(access_token) {
  try {
    await fetch(`${SUPA_URL}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { ...BASE_HEADERS, Authorization: `Bearer ${access_token}` },
      // Con mala señal no se deja a la persona esperando para salir.
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
    });
  } catch {}
}

// Junta lo que trae la respuesta de error del servidor (código + mensaje).
function textoError(j) {
  if (!j || typeof j !== "object") return "";
  return [j.error_code, j.error, j.msg, j.error_description, j.message]
    .filter(x => typeof x === "string" && x).join(" ");
}

// Traduce los códigos/mensajes que devuelve GoTrue a frases en español
// que el usuario pueda entender. Si no hay match, devuelve null.
export function traducirErrorAuth(msg) {
  if (!msg) return null;
  const m = String(msg).toLowerCase();
  if (m.includes("invalid_credentials") || m.includes("invalid login credentials") || m.includes("invalid_grant")) {
    return "El correo o la contraseña no coinciden. Revíselos o toque «Olvidé mi contraseña».";
  }
  if (m.includes("email_not_confirmed") || m.includes("email not confirmed")) {
    return "Falta confirmar su correo. Toque «Olvidé mi contraseña» y entre con el código.";
  }
  if (m.includes("weak_password") || m.includes("password should be")) {
    return "Esa contraseña es muy corta o muy fácil. Pruebe con una más larga.";
  }
  if (m.includes("over_request_rate_limit")) {
    return "Fueron muchos intentos seguidos. Espere un minuto e intente de nuevo.";
  }
  // El servidor contesta lo mismo ("expired or is invalid") cuando el código
  // está mal escrito y cuando ya venció: se dicen las dos posibilidades.
  if (m.includes("expired") && m.includes("invalid")) {
    return "El código no es correcto o ya venció. Revise los números o pida uno nuevo.";
  }
  if (m.includes("otp_expired") || m.includes("expired") || m.includes("token has expired")) {
    return "El código ya venció. Pida uno nuevo.";
  }
  if (m.includes("invalid") && (m.includes("token") || m.includes("otp") || m.includes("code"))) {
    return "Código incorrecto. Revise los números que le llegaron al correo.";
  }
  if (m.includes("rate") && m.includes("limit")) {
    return "Pidió códigos muy seguido. Espere un minuto e intente de nuevo.";
  }
  if (m.includes("over_email_send_rate_limit")) {
    return "Se enviaron demasiados códigos. Espere unos minutos.";
  }
  if (m.includes("email") && m.includes("not") && m.includes("authorized")) {
    return "Ese correo no está autorizado. Pídale al administrador que lo agregue.";
  }
  if (m.startsWith("http ") || /^http \d/.test(m)) {
    return `El servidor no respondió bien (${msg}). Intente de nuevo en un momento.`;
  }
  // Lo que no se reconoce llega en inglés: se avisa en claro y se deja el
  // detalle entre paréntesis por si hay que reportarlo.
  return `No se pudo completar. Intente de nuevo en un momento. (${String(msg).slice(0, 120)})`;
}

// Detecta tokens en el hash de la URL (después del redirect del email).
// Si los encuentra, los guarda y limpia el hash. Devuelve la sesión nueva
// o null si no había nada que procesar.
export async function recogerSesionDesdeURL() {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (!hash || !hash.includes("access_token=")) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (!access_token) return null;
  const sesion = {
    access_token,
    refresh_token,
    expires_at: parseInt(params.get("expires_at")) || Math.floor(Date.now() / 1000) + 3600,
    token_type: params.get("token_type") || "bearer",
  };
  // Pedir info del user para guardar email
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/user`, {
      headers: { ...BASE_HEADERS, Authorization: `Bearer ${access_token}` },
    });
    if (r.ok) {
      const user = await r.json();
      sesion.user = { id: user.id, email: user.email };
    }
  } catch {}
  guardarSesion(sesion);
  // Limpiar el hash sin recargar
  try {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  } catch {}
  return sesion;
}

// Sincrono: devuelve la sesion guardada SIN tocar la red. Si el token
// expiro, devuelve null. Util para checks rapidos donde no queremos
// bloquear el render. Para casos donde necesitamos garantizar sesion
// valida usa sesionActualConRefresh().
export function sesionActual() {
  const s = leerSesion();
  if (!s) return null;
  if (s.expires_at && s.expires_at * 1000 < Date.now()) {
    return null;
  }
  return s;
}

// Asincrono: si el token expiro pero hay refresh_token, lo usa para
// pedir un access_token nuevo a Supabase. Guarda la sesion renovada
// y la devuelve. Si refresh falla, limpia y devuelve null.
export async function sesionActualConRefresh() {
  const s = leerSesion();
  if (!s) return null;
  const expiradoYa = s.expires_at && s.expires_at * 1000 < Date.now();
  // Si vence en menos de 60 segundos lo renovamos proactivamente para
  // evitar que se venza en medio de una request.
  const proximoAVencer = s.expires_at && s.expires_at * 1000 < Date.now() + 60_000;
  if (!expiradoYa && !proximoAVencer) return s;
  if (!s.refresh_token) {
    limpiarSesion();
    return null;
  }
  const nuevo = await refrescarToken(s.refresh_token);
  // Sin señal (o el servidor caído) no se pudo renovar: se conserva la sesión
  // tal como está y se vuelve a intentar la próxima vez. Antes se borraba y
  // la app pedía otro código por correo.
  if (nuevo && nuevo.sinRed) return s;
  if (!nuevo) {
    limpiarSesion();
    return null;
  }
  // Preservamos el user (rol/nombre/modulos) que ya teniamos.
  const sesionNueva = { ...nuevo, user: s.user || nuevo.user };
  guardarSesion(sesionNueva);
  return sesionNueva;
}

// Llama a /auth/v1/token?grant_type=refresh_token con el refresh_token
// guardado para conseguir un access_token nuevo. Devuelve la sesion
// renovada (sin user) o null.
async function refrescarToken(refresh_token) {
  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: BASE_HEADERS,
      body: JSON.stringify({ refresh_token }),
    });
    if (!r.ok) {
      console.warn("refrescarToken HTTP", r.status);
      // 5xx / 429: el servidor no pudo atender (no es que rechazó la sesión).
      // 4xx: sí la rechazó — hay que entrar de nuevo.
      return (r.status >= 500 || r.status === 429) ? { sinRed: true } : null;
    }
    const data = await r.json();
    if (!data?.access_token) return null;
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      token_type: data.token_type || "bearer",
      user: data.user ? { id: data.user.id, email: data.user.email } : undefined,
    };
  } catch (e) {
    console.warn("refrescarToken excepcion:", e?.message || e);
    return { sinRed: true };
  }
}

export async function cerrarSesion() {
  const s = leerSesion();
  if (!s) return true;
  await cerrarEnServidor(s.access_token);
  limpiarSesion();
  return true;
}
