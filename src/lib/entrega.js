// Entregar con saldo: antes de marcar «Entregado» se pregunta si ya pagaron.
//
// Por qué existe: la app dejaba entregar sin preguntar, y en diciembre de 2026
// «Por cobrar» decía $11,041.55 cuando nadie debía nada — eran 27 pedidos
// entregados y pagados a los que nunca se les anotó el último pago.

import { abonosConPagoFinal, saldoPedido, sumarAbonos, totalPedido } from "./dominio.js";
import { pushCobro } from "./feedback.js";

/**
 * ¿Toca preguntar? Solo al PASAR a «Entregado», si falta dinero, y solo a quien
 * puede ver precios (el resto entrega sin que se le muestre el saldo).
 */
export const debePreguntarPago = (p, estatusPrevio, estatusNuevo, esAdmin) =>
  !!esAdmin && !!p && !p.esCotizacion &&
  estatusNuevo === "Entregado" && estatusPrevio !== "Entregado" &&
  saldoPedido(p) > 0.009;

/**
 * Hace la pregunta. Devuelve lo que hay que guardar junto con el estado:
 * `{ abonos, anticipo }` si ya pagaron (anticipo = suma de los abonos, igual que
 * lo deja el formulario), `{}` si queda por cobrar, `null` si canceló.
 */
export async function preguntarPago(p, { fecha } = {}) {
  const r = await pushCobro({ numero: p.id, cliente: p.cliente, saldo: saldoPedido(p), total: totalPedido(p) });
  if (!r) return null;
  if (!r.pagado) return {};
  const abonos = abonosConPagoFinal(p, { metodo: r.metodo, fecha });
  return { abonos, anticipo: sumarAbonos({ abonos }).toFixed(2) };
}
