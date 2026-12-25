// Lista de Confección: qué pedidos salen en cada filtro, en qué orden y cuántos
// hay. Vive aparte (sin pantalla) para poder probarla.
//
// Lo que arregla (auditoría 25-dic-2026):
//  · El número de la pestaña "Todos" contaba TODO lo registrado (135) y la
//    lista mostraba solo los activos sin vencer (un puñado).
//  · Los vencidos se escondían de la lista principal.
//  · Los pedidos en estado "Pendiente" no salían en ninguna pestaña.
//  · La lista iba por número de pedido, no por lo que urge.
//  · Buscar se quedaba en la pestaña abierta: un pedido ya entregado "no
//    aparecía".

import { ESTATUS_CERRADOS } from "./constants.js";
import { saldoPedido } from "./dominio.js";
import { hoy } from "./fechas.js";

export const FILTRO_INICIAL = "Activos";
/** Estados con pastilla propia, en el orden en que camina un pedido. */
export const FILTROS_ESTADO = ["Pendiente", "Corte", "Producción", "Listo"];

/** Pedido firme: no es cotización. */
export const esPedidoFirme = p => !!p && !p.esCotizacion && p.estatus !== "Cotización";
/** Ya salió del taller (entregado o cancelado). */
export const estaCerrado = p => ESTATUS_CERRADOS.includes(p?.estatus);

const fechaOk = f => (/^\d{4}-\d{2}-\d{2}/.test(String(f || "")) ? String(f).slice(0, 10) : "");

/** Pasó la fecha prometida y sigue en el taller. */
export const esVencido = (p, ref = hoy()) => {
  const f = fechaOk(p?.fechaEntrega);
  return !!f && !estaCerrado(p) && f < ref;
};

const plano = v =>
  String(v ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const CAMPOS_BUSQUEDA = [
  "cliente", "nombreContacto", "telefono", "tipoPrenda", "tela", "color",
  "costurera", "notas", "descripcion", "estatus", "fechaEntrega", "tipoDocumento",
];

/** ¿El pedido tiene el texto buscado? No distingue mayúsculas ni tildes. */
export function coincide(p, texto) {
  const q = plano(texto).trim();
  if (!q) return true;
  if (String(p.id ?? "").padStart(4, "0").includes(q)) return true;
  return CAMPOS_BUSQUEDA.some(c => p[c] && plano(p[c]).includes(q));
}

const num = v => Number(v) || 0;

// Orden de trabajo: lo más atrasado primero, después lo que se entrega antes;
// los que no tienen fecha van al final (el más nuevo primero).
const porEntrega = (a, b) => {
  const fa = fechaOk(a.fechaEntrega), fb = fechaOk(b.fechaEntrega);
  if (fa && fb) return fa < fb ? -1 : fa > fb ? 1 : num(b.id) - num(a.id);
  if (fa) return -1;
  if (fb) return 1;
  return num(b.id) - num(a.id);
};

// Entregados: el más reciente primero.
const fechaCierre = p => fechaOk(p.fechaEntregaReal) || fechaOk(p.fechaEntrega) || fechaOk(p.fecha);
const porCierre = (a, b) => {
  const fa = fechaCierre(a), fb = fechaCierre(b);
  return fa === fb ? num(b.id) - num(a.id) : fa < fb ? 1 : -1;
};

const debe = p => p.estatus !== "Cancelado" && saldoPedido(p) > 0.009;

/**
 * Pedidos que se muestran, ya ordenados.
 * Con texto de búsqueda se busca en TODOS los pedidos firmes (sin importar el
 * filtro): primero los que siguen en el taller, después los entregados.
 */
export function listarPedidos(pedidos, { filtro = FILTRO_INICIAL, busqueda = "", ref = hoy() } = {}) {
  const firmes = (pedidos || []).filter(esPedidoFirme);
  if (String(busqueda || "").trim()) {
    const hallados = firmes.filter(p => coincide(p, busqueda));
    return [
      ...hallados.filter(p => !estaCerrado(p)).sort(porEntrega),
      ...hallados.filter(estaCerrado).sort(porCierre),
    ];
  }
  if (filtro === "Entregados") return firmes.filter(estaCerrado).sort(porCierre);
  if (filtro === "Vencidos") return firmes.filter(p => esVencido(p, ref)).sort(porEntrega);
  if (filtro === "PorCobrar") return firmes.filter(debe).sort((a, b) => saldoPedido(b) - saldoPedido(a) || num(b.id) - num(a.id));
  if (filtro && filtro !== "Activos") return firmes.filter(p => p.estatus === filtro).sort(porEntrega);
  return firmes.filter(p => !estaCerrado(p)).sort(porEntrega);
}

/** Cuántos hay en cada filtro. Cada número es lo que la lista muestra al tocarlo. */
export function contarPedidos(pedidos, ref = hoy()) {
  const c = { Activos: 0, Vencidos: 0, Entregados: 0, PorCobrar: 0, montoPorCobrar: 0 };
  for (const e of FILTROS_ESTADO) c[e] = 0;
  for (const p of (pedidos || []).filter(esPedidoFirme)) {
    if (debe(p)) {
      c.PorCobrar++;
      c.montoPorCobrar += saldoPedido(p);
    }
    if (estaCerrado(p)) {
      c.Entregados++;
      continue;
    }
    c.Activos++;
    if (esVencido(p, ref)) c.Vencidos++;
    if (FILTROS_ESTADO.includes(p.estatus)) c[p.estatus]++;
  }
  c.montoPorCobrar = +c.montoPorCobrar.toFixed(2);
  return c;
}
