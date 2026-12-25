// Último usuario que el servidor confirmó como autorizado en ESTE aparato.
//
// Para qué: al abrir la app se vuelve a preguntar al servidor si la persona
// sigue autorizada. Antes, si esa pregunta no se podía hacer (sin señal, el
// servidor caído), la app cerraba la sesión y pedía otro código por correo —
// en un taller con mala señal eso pasaba al abrirla. Ahora, si no se puede
// preguntar, se entra con lo último que el servidor confirmó, siempre que
// haya sido hace pocos días. Si el servidor SÍ contesta y dice que la persona
// ya no está autorizada, se cierra la sesión igual que antes.

const KEY = "TALLER_USUARIO_VALIDADO";

/** Días que vale la última confirmación cuando no hay forma de preguntar. */
export const DIAS_GRACIA = 7;

const norm = e => String(e || "").trim().toLowerCase();

/**
 * ¿Sirve este registro para entrar sin poder preguntar al servidor?
 * Pura (sin localStorage ni reloj) para poder probarla.
 */
export function vigente(registro, email, ahora, dias = DIAS_GRACIA) {
  if (!registro || typeof registro !== "object") return false;
  if (!registro.rol || !registro.en) return false;
  if (!norm(email) || norm(registro.email) !== norm(email)) return false;
  const edad = ahora - Number(registro.en);
  if (!(edad >= 0)) return false; // reloj atrasado o dato roto: no se confía
  return edad <= dias * 86400000;
}

/** Anota al usuario que el servidor acaba de confirmar. */
export function recordarUsuarioValidado(u, ahora = Date.now()) {
  if (!u || !u.email || !u.rol) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({
      email: norm(u.email),
      rol: u.rol,
      nombre: u.nombre || null,
      modulos: Array.isArray(u.modulos) && u.modulos.length ? u.modulos : null,
      en: ahora,
    }));
  } catch {}
}

/** El último usuario confirmado, si es de este correo y sigue vigente. */
export function usuarioValidadoReciente(email, ahora = Date.now()) {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!vigente(r, email, ahora)) return null;
    return { email: r.email, rol: r.rol, nombre: r.nombre, modulos: r.modulos, activo: true };
  } catch {
    return null;
  }
}

export function olvidarUsuarioValidado() {
  try { localStorage.removeItem(KEY); } catch {}
}
