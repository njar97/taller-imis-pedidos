// Lista de costureras para asignar un pedido.
//
// Antes estaba fija en el código (constants.js → COLABORADORAS): para agregar a
// una persona nueva había que tocar el programa. Ahora se edita en
// Configuración → "Costureras" y se guarda en taller_config (key "costureras").
// Si nunca se editó, sale la lista de siempre.

import { COLABORADORAS } from "./constants.js";

export const SIN_ASIGNAR = "(Sin asignar)";

const limpiar = lista =>
  [...new Set((Array.isArray(lista) ? lista : [])
    .map(n => String(n || "").trim())
    .filter(n => n && n !== SIN_ASIGNAR))];

/** Nombres guardados en Configuración; si no hay, los de siempre. Sin "(Sin asignar)". */
export function costurerasGuardadas() {
  const cfg = typeof window !== "undefined" ? window.__TALLER_CONFIG__?.costureras : null;
  const guardadas = limpiar(cfg);
  return guardadas.length ? guardadas : limpiar(COLABORADORAS);
}

/** Opciones para un selector: "(Sin asignar)" + la lista. Si el pedido ya tiene
 *  a alguien que no está en la lista (la quitaron después), se conserva para
 *  que el selector muestre a quien de verdad lo tiene. */
export function listaCostureras(actual) {
  const out = [SIN_ASIGNAR, ...costurerasGuardadas()];
  const a = String(actual || "").trim();
  if (a && !out.includes(a)) out.push(a);
  return out;
}

export { limpiar as limpiarCostureras };
