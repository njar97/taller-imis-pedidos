import { describe, it, expect, afterEach } from "vitest";
import { abonosConPagoFinal, saldoPedido, sumarAbonos } from "./dominio.js";
import { debePreguntarPago, preguntarPago } from "./entrega.js";
import { _getConfirm, _clearConfirm } from "./feedback.js";

const pedido = (extra = {}) => ({ id: 125, cliente: "Prueba", tipoPrenda: "Estola", precio: "420", estatus: "Listo", fecha: "2026-10-14", abonos: [], ...extra });
const responder = v => { const c = _getConfirm(); _clearConfirm(); c.resolve(v); };

describe("abonosConPagoFinal", () => {
  it("deja el saldo en cero", () => {
    const p = pedido({ abonos: [{ id: 1, monto: "210" }] });
    const abonos = abonosConPagoFinal(p, { metodo: "Efectivo", fecha: "2026-12-25", id: 99 });
    expect(abonos).toHaveLength(2);
    expect(abonos[1]).toEqual({ id: 99, monto: 210, nota: "Pago final", metodo: "Efectivo", fecha: "2026-12-25" });
    expect(saldoPedido({ ...p, abonos })).toBe(0);
  });
  it("no pierde el anticipo que vivía solo en su campo", () => {
    const p = pedido({ precio: "$1457.70", anticipo: "$728.85", abonos: null });
    const abonos = abonosConPagoFinal(p, { id: 99 });
    expect(abonos.map(a => a.monto)).toEqual([728.85, 728.85]);
    expect(abonos[0].fecha).toBe("2026-10-14");
    expect(sumarAbonos({ ...p, abonos })).toBeCloseTo(1457.7, 2);
  });
  it("no toca la lista original ni agrega nada si ya estaba pagado", () => {
    const original = [{ id: 1, monto: 420 }];
    const p = pedido({ abonos: original });
    expect(abonosConPagoFinal(p)).toEqual(original);
    expect(original).toHaveLength(1);
  });
  it("sirve para bordados y cuellos (total en precioT)", () => {
    const b = { id: 8, cliente: "Prueba", precioT: "35.00", abonos: null };
    expect(abonosConPagoFinal(b, { id: 5 }).map(a => a.monto)).toEqual([35]);
  });
});

describe("debePreguntarPago", () => {
  it("solo al pasar a Entregado, con saldo y a quien ve precios", () => {
    expect(debePreguntarPago(pedido(), "Listo", "Entregado", true)).toBe(true);
    expect(debePreguntarPago(pedido(), "Listo", "Entregado", false)).toBe(false);
    expect(debePreguntarPago(pedido(), "Entregado", "Entregado", true)).toBe(false);
    expect(debePreguntarPago(pedido(), "Corte", "Listo", true)).toBe(false);
    expect(debePreguntarPago(pedido(), "Listo", "Cancelado", true)).toBe(false);
    expect(debePreguntarPago(pedido({ abonos: [{ monto: 420 }] }), "Listo", "Entregado", true)).toBe(false);
    expect(debePreguntarPago(pedido({ precio: "" }), "Listo", "Entregado", true)).toBe(false);
    expect(debePreguntarPago(pedido({ esCotizacion: true }), "Cotización", "Entregado", true)).toBe(false);
  });
});

describe("preguntarPago", () => {
  afterEach(() => _clearConfirm());
  it("muestra lo que falta y anota el pago si dicen que sí", async () => {
    const r = preguntarPago(pedido({ anticipo: "210" }), { fecha: "2026-12-20" });
    expect(_getConfirm()).toMatchObject({ tipo: "cobro", numero: 125, saldo: 210, total: 420 });
    responder({ pagado: true, metodo: "Transferencia" });
    const { abonos, anticipo } = await r;
    expect(anticipo).toBe("420.00");
    expect(abonos[1]).toMatchObject({ monto: 210, metodo: "Transferencia", fecha: "2026-12-20" });
  });
  it("«todavía no» no toca los pagos y cancelar devuelve null", async () => {
    let r = preguntarPago(pedido());
    responder({ pagado: false });
    expect(await r).toEqual({});
    r = preguntarPago(pedido());
    responder(null);
    expect(await r).toBe(null);
  });
});
