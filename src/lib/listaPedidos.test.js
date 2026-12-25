import { describe, it, expect } from "vitest";
import { listarPedidos, contarPedidos, coincide, esVencido, esPedidoFirme } from "./listaPedidos.js";

const HOY = "2026-12-25";
const P = (id, extra = {}) => ({ id, cliente: "Cliente " + id, estatus: "Corte", ...extra });

const PEDIDOS = [
  P(1, { estatus: "Entregado", fechaEntrega: "2026-11-01", fechaEntregaReal: "2026-11-03", precio: "100", abonos: [{ monto: 100 }] }),
  P(2, { estatus: "Pendiente", fechaEntrega: "2026-12-11", precio: "420", anticipo: "210" }),
  P(3, { estatus: "Corte", fechaEntrega: "2026-12-30", cliente: "Peña Blanca" }),
  P(4, { estatus: "Producción" }),
  P(5, { estatus: "Listo", fechaEntrega: "2026-12-25", precio: "50" }),
  P(6, { estatus: "Cotización", esCotizacion: true, precio: "900" }),
  P(7, { estatus: "Pendiente", esCotizacion: true, precio: "678" }),
  P(8, { estatus: "Entregado", fechaEntrega: "2026-12-20", precio: "80" }),
  P(9, { estatus: "Pendiente" }),
];

describe("lista de pedidos", () => {
  it("las cotizaciones no cuentan como pedidos", () => {
    expect(esPedidoFirme(PEDIDOS[5])).toBe(false);
    expect(esPedidoFirme(PEDIDOS[6])).toBe(false);
    expect(esPedidoFirme(PEDIDOS[1])).toBe(true);
  });

  it("vencido = pasó la fecha y sigue en el taller; hoy todavía no es vencido", () => {
    expect(esVencido(PEDIDOS[1], HOY)).toBe(true);
    expect(esVencido(PEDIDOS[4], HOY)).toBe(false);
    expect(esVencido(PEDIDOS[0], HOY)).toBe(false);
    expect(esVencido(P(20, { fechaEntrega: "11-12" }), HOY)).toBe(false);
  });

  it("Activos: incluye los vencidos, primero lo más atrasado, sin fecha al final", () => {
    const ids = listarPedidos(PEDIDOS, { ref: HOY }).map(p => p.id);
    expect(ids).toEqual([2, 5, 3, 9, 4]);
  });

  it("cada número es lo que la lista muestra", () => {
    const c = contarPedidos(PEDIDOS, HOY);
    for (const f of ["Activos", "Vencidos", "Pendiente", "Corte", "Producción", "Listo", "Entregados", "PorCobrar"]) {
      expect(listarPedidos(PEDIDOS, { filtro: f, ref: HOY }).length, f).toBe(c[f]);
    }
    expect(c.Activos).toBe(5);
    expect(c.Vencidos).toBe(1);
    expect(c.Pendiente).toBe(2);
    expect(c.Entregados).toBe(2);
  });

  it("Entregados: el más reciente primero", () => {
    expect(listarPedidos(PEDIDOS, { filtro: "Entregados", ref: HOY }).map(p => p.id)).toEqual([8, 1]);
  });

  it("Por cobrar: los que deben (también entregados), el que más debe primero, y cuadra con el monto", () => {
    const lista = listarPedidos(PEDIDOS, { filtro: "PorCobrar", ref: HOY });
    expect(lista.map(p => p.id)).toEqual([2, 8, 5]);
    expect(contarPedidos(PEDIDOS, HOY).montoPorCobrar).toBe(210 + 80 + 50);
  });

  it("buscar busca en todos los pedidos, sin tildes ni mayúsculas", () => {
    expect(listarPedidos(PEDIDOS, { filtro: "Vencidos", busqueda: "pena", ref: HOY }).map(p => p.id)).toEqual([3]);
    expect(listarPedidos(PEDIDOS, { busqueda: "cliente 1", ref: HOY }).map(p => p.id)).toEqual([1]);
    expect(listarPedidos(PEDIDOS, { busqueda: "0008", ref: HOY }).map(p => p.id)).toEqual([8]);
    expect(listarPedidos(PEDIDOS, { busqueda: "no existe", ref: HOY })).toEqual([]);
    // una cotización nunca sale en la lista de pedidos
    expect(listarPedidos(PEDIDOS, { busqueda: "cliente 6", ref: HOY })).toEqual([]);
  });

  it("coincide con el teléfono y el contacto", () => {
    expect(coincide({ id: 1, telefono: "7777-1234" }, "1234")).toBe(true);
    expect(coincide({ id: 1, nombreContacto: "Doña Ángela" }, "angela")).toBe(true);
    expect(coincide({ id: 1, cliente: "X" }, "zzz")).toBe(false);
  });
});
