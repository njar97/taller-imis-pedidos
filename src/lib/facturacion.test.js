import { describe, it, expect } from "vitest";
import { totalFacturado, facturasVigentes, alertasDuplicado, descripcionResumen } from "./facturacion.js";

const AHORA = Date.parse("2026-12-25T15:00:00Z");
const F = (total, extra = {}) => ({ total, estado: "PROCESADO", ambiente: "01", creado_en: "2026-12-01T10:00:00Z", ...extra });

describe("facturas vigentes", () => {
  it("no cuentan las invalidadas, anuladas, rechazadas ni las de prueba", () => {
    const fs = [
      F(100),
      F(50, { estado: "INVALIDADO 2026-12-02" }),
      F(30, { estado: "Anulada" }),
      F(20, { estado: "RECHAZADO" }),
      F(999, { ambiente: "00" }),
    ];
    expect(facturasVigentes(fs).map(f => f.total)).toEqual([100]);
    expect(totalFacturado(fs, 150)).toEqual({ facturado: 100, saldo: 50 });
  });
});

describe("candado de factura repetida", () => {
  it("sin facturas vigentes no frena", () => {
    expect(alertasDuplicado([], 100, 100, AHORA)).toEqual([]);
    expect(alertasDuplicado([F(100, { estado: "INVALIDADO" })], 100, 100, AHORA)).toEqual([]);
    expect(alertasDuplicado([F(100, { ambiente: "00" })], 100, 100, AHORA)).toEqual([]);
  });

  it("frena si ya hay una vigente por el mismo monto (el caso del anticipo repetido)", () => {
    const a = alertasDuplicado([F(93.34, { numero_control: "DTE-01-X" })], 93.34, 280, AHORA);
    expect(a.length).toBe(1);
    expect(a[0]).toContain("$93.34");
    expect(a[0]).toContain("DTE-01-X");
  });

  it("frena si se emitió otra hace pocos minutos", () => {
    const hace4 = new Date(AHORA - 4 * 60000).toISOString();
    const a = alertasDuplicado([F(50, { creado_en: hace4 })], 80, 500, AHORA);
    expect(a).toEqual(["Hace 4 minutos se emitió una factura de este pedido."]);
  });

  it("frena si el pedido quedaría facturado por más de su precio", () => {
    const a = alertasDuplicado([F(200)], 150, 300, AHORA);
    expect(a.length).toBe(1);
    expect(a[0]).toContain("$350.00");
    expect(a[0]).toContain("$300.00");
  });

  it("un segundo cobro normal (anticipo y luego el resto) no frena", () => {
    expect(alertasDuplicado([F(100)], 200, 300, AHORA)).toEqual([]);
  });
});

describe("descripción en una sola línea", () => {
  it("junta cantidades por prenda", () => {
    const pedido = { id: 7, tipoPrenda: "", cliente: "Colegio" };
    const d = { lineas: [{ tipo: "Camisa polo", qty: 20, precio: 8 }, { tipo: "Camisa polo", qty: 10, precio: 9 }, { tipo: "Pantalón", qty: 12, precio: 12 }] };
    expect(descripcionResumen(pedido, d)).toBe("30 Camisa polo, 12 Pantalón");
  });

  it("sin prendas cargadas usa la prenda o el cliente", () => {
    expect(descripcionResumen({ id: 7, tipoPrenda: "Delantal", cliente: "X" }, { lineas: [] })).toBe("Delantal");
    expect(descripcionResumen({ id: 7, cliente: "X" }, { lineas: [] })).toBe("X");
  });
});
