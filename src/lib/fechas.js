// Fechas del taller — UNA sola definición de "hoy" y de "cuántos días faltan".
//
// POR QUÉ EXISTE
// Antes cada pantalla hacía `new Date().toISOString().split("T")[0]`. Eso da la
// fecha de Londres (UTC): en El Salvador (UTC−6) de 6:00 p. m. a medianoche la
// app creía que ya era mañana — pedidos, abonos y entregas quedaban con fecha
// del día siguiente y los pedidos "vencían" seis horas antes.
//
// Y los días que faltan se sacaban con `Math.ceil((mediodía de la fecha − ahora)
// / 24 h)`, que antes del mediodía contaba un día de más (mañana = "2 días").
//
// Todo acá trabaja con textos "AAAA-MM-DD" y días de calendario, sin horas.

export const TZ_TALLER = "America/El_Salvador";

const p2 = n => String(n).padStart(2, "0");

/** "AAAA-MM-DD" de un Date usando SUS partes locales (para fechas armadas con
 *  new Date(año, mes, día), como las celdas del calendario). */
export function fechaISO(d) {
  if (!(d instanceof Date) || isNaN(d)) return "";
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/** Fecha de hoy EN EL SALVADOR, "AAAA-MM-DD". `ahora` se puede pasar en tests. */
export function hoy(ahora = new Date()) {
  try {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ_TALLER, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(ahora);
    const v = t => (partes.find(x => x.type === t) || {}).value;
    const y = v("year"), m = v("month"), d = v("day");
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch { /* navegador viejo sin zonas horarias: cae a la hora del aparato */ }
  return fechaISO(ahora);
}

// Milisegundos de la medianoche UTC de un "AAAA-MM-DD" (solo para restar días).
function msDia(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fecha || "").trim());
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}

/** Días de calendario que faltan para `fecha` (0 = hoy, 1 = mañana, −1 = ayer).
 *  null si la fecha está vacía o no se entiende. */
export function diasPara(fecha, ref = hoy()) {
  const a = msDia(ref), b = msDia(fecha);
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/** Días de calendario que pasaron desde `fecha` (0 = hoy, 1 = ayer). */
export function diasDesde(fecha, ref = hoy()) {
  const d = diasPara(fecha, ref);
  if (d === null) return null;
  return d === 0 ? 0 : -d;   // sin esto, hoy daba −0
}

/** `fecha` + n días, "AAAA-MM-DD". Sin fecha, parte de hoy. */
export function sumarDias(fecha, n) {
  const base = msDia(fecha || hoy());
  if (isNaN(base)) return "";
  const d = new Date(base + (Number(n) || 0) * 86400000);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}

/** ¿La fecha ya pasó? (estrictamente antes de hoy). */
export function yaPaso(fecha, ref = hoy()) {
  const d = diasPara(fecha, ref);
  return d !== null && d < 0;
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "AAAA-MM-DD" → "vie 26 dic" (con año si no es el actual). Texto vacío si no hay fecha. */
export function fechaCorta(fecha, ref = hoy()) {
  const ms = msDia(fecha);
  if (isNaN(ms)) return fecha ? String(fecha) : "";
  const d = new Date(ms);
  const base = `${DIAS_CORTOS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES_CORTOS[d.getUTCMonth()]}`;
  return String(ref).slice(0, 4) === String(d.getUTCFullYear()) ? base : `${base} ${d.getUTCFullYear()}`;
}

/** Texto de cuánto falta: "Hoy", "Mañana", "En 5 días", "Venció ayer", "Venció hace 3 días". */
export function textoFaltan(fecha, ref = hoy()) {
  const d = diasPara(fecha, ref);
  if (d === null) return "";
  if (d === 0) return "Hoy";
  if (d === 1) return "Mañana";
  if (d > 1) return `En ${d} días`;
  if (d === -1) return "Venció ayer";
  return `Venció hace ${-d} días`;
}
