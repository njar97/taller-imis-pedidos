import { describe, it, expect } from "vitest";
import { vigente, DIAS_GRACIA } from "./sesionLocal.js";

const DIA = 86400000;
const AHORA = 1_800_000_000_000;
const reg = (extra = {}) => ({ email: "ana@taller.com", rol: "admin", en: AHORA - DIA, ...extra });

describe("vigente — entrar sin poder preguntar al servidor", () => {
  it("vale si el servidor lo confirmó hace poco", () => {
    expect(vigente(reg(), "ana@taller.com", AHORA)).toBe(true);
  });

  it("no distingue mayúsculas ni espacios en el correo", () => {
    expect(vigente(reg(), "  Ana@Taller.com ", AHORA)).toBe(true);
  });

  it("vale justo hasta el último día de gracia", () => {
    expect(vigente(reg({ en: AHORA - DIAS_GRACIA * DIA }), "ana@taller.com", AHORA)).toBe(true);
    expect(vigente(reg({ en: AHORA - DIAS_GRACIA * DIA - 1 }), "ana@taller.com", AHORA)).toBe(false);
  });

  it("no vale para otro correo", () => {
    expect(vigente(reg(), "otra@taller.com", AHORA)).toBe(false);
  });

  it("no vale sin rol, sin fecha o sin registro", () => {
    expect(vigente(reg({ rol: "" }), "ana@taller.com", AHORA)).toBe(false);
    expect(vigente(reg({ en: 0 }), "ana@taller.com", AHORA)).toBe(false);
    expect(vigente(null, "ana@taller.com", AHORA)).toBe(false);
    expect(vigente("texto", "ana@taller.com", AHORA)).toBe(false);
  });

  it("no vale si la fecha guardada está en el futuro (reloj cambiado)", () => {
    expect(vigente(reg({ en: AHORA + DIA }), "ana@taller.com", AHORA)).toBe(false);
  });

  it("no vale sin correo", () => {
    expect(vigente(reg(), "", AHORA)).toBe(false);
  });
});
