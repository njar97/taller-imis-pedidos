import { describe, it, expect } from "vitest";
import { hoy, fechaISO, diasPara, diasDesde, sumarDias, yaPaso, fechaCorta, textoFaltan } from "./fechas.js";

describe("hoy() — fecha de El Salvador, no de Londres", () => {
  it("a las 7 p. m. de El Salvador sigue siendo el mismo día", () => {
    // 2026-12-24 19:00 en El Salvador = 2026-12-25 01:00 UTC
    expect(hoy(new Date("2026-12-25T01:00:00Z"))).toBe("2026-12-24");
  });
  it("a las 11:59 p. m. de El Salvador sigue siendo el mismo día", () => {
    expect(hoy(new Date("2026-12-25T05:59:00Z"))).toBe("2026-12-24");
  });
  it("a medianoche de El Salvador cambia el día", () => {
    expect(hoy(new Date("2026-12-25T06:00:00Z"))).toBe("2026-12-25");
  });
  it("a media mañana da el día normal", () => {
    expect(hoy(new Date("2026-03-05T16:00:00Z"))).toBe("2026-03-05");
  });
});

describe("fechaISO()", () => {
  it("usa las partes locales del Date", () => {
    expect(fechaISO(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(fechaISO(new Date(2026, 11, 31))).toBe("2026-12-31");
  });
  it("devuelve vacío con algo que no es fecha", () => {
    expect(fechaISO(null)).toBe("");
    expect(fechaISO(new Date("nada"))).toBe("");
  });
});

describe("diasPara() / diasDesde() — días de calendario", () => {
  it("hoy = 0, mañana = 1, ayer = -1", () => {
    expect(diasPara("2026-12-24", "2026-12-24")).toBe(0);
    expect(diasPara("2026-12-25", "2026-12-24")).toBe(1);
    expect(diasPara("2026-12-23", "2026-12-24")).toBe(-1);
  });
  it("cruza meses y años", () => {
    expect(diasPara("2027-01-02", "2026-12-24")).toBe(9);
    expect(diasPara("2026-03-01", "2026-02-27")).toBe(2);
  });
  it("null si no hay fecha o no se entiende", () => {
    expect(diasPara("", "2026-12-24")).toBe(null);
    expect(diasPara(null, "2026-12-24")).toBe(null);
    expect(diasPara("pronto", "2026-12-24")).toBe(null);
  });
  it("acepta fechas con hora pegada", () => {
    expect(diasPara("2026-12-26T10:00:00", "2026-12-24")).toBe(2);
  });
  it("diasDesde es el espejo", () => {
    expect(diasDesde("2026-12-17", "2026-12-24")).toBe(7);
    expect(diasDesde("2026-12-24", "2026-12-24")).toBe(0);
    expect(diasDesde("", "2026-12-24")).toBe(null);
  });
});

describe("sumarDias()", () => {
  it("suma dentro del mes y cruzando mes y año", () => {
    expect(sumarDias("2026-12-24", 7)).toBe("2026-12-31");
    expect(sumarDias("2026-12-24", 8)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("yaPaso()", () => {
  it("hoy todavía no pasó; ayer sí", () => {
    expect(yaPaso("2026-12-24", "2026-12-24")).toBe(false);
    expect(yaPaso("2026-12-23", "2026-12-24")).toBe(true);
    expect(yaPaso("", "2026-12-24")).toBe(false);
  });
});

describe("textos", () => {
  it("fechaCorta", () => {
    expect(fechaCorta("2026-12-25", "2026-12-24")).toBe("vie 25 dic");
    expect(fechaCorta("2027-01-02", "2026-12-24")).toBe("sáb 2 ene 2027");
    expect(fechaCorta("", "2026-12-24")).toBe("");
  });
  it("textoFaltan", () => {
    expect(textoFaltan("2026-12-24", "2026-12-24")).toBe("Hoy");
    expect(textoFaltan("2026-12-25", "2026-12-24")).toBe("Mañana");
    expect(textoFaltan("2026-12-29", "2026-12-24")).toBe("En 5 días");
    expect(textoFaltan("2026-12-23", "2026-12-24")).toBe("Venció ayer");
    expect(textoFaltan("2026-12-20", "2026-12-24")).toBe("Venció hace 4 días");
    expect(textoFaltan("", "2026-12-24")).toBe("");
  });
});
