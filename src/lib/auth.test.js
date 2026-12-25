import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { entrarConClave, cambiarClave, cerrarSesion, sesionActual, traducirErrorAuth } from "./auth.js";

// Servidor de mentira: cada prueba dice qué contesta cada dirección.
let pedidos;
let respuestas;
const contesta = (status, cuerpo) => () => new Response(JSON.stringify(cuerpo), { status });
const cae = () => { throw new TypeError("Failed to fetch"); };

const TOKEN = { access_token: "tok", refresh_token: "ref", expires_in: 3600, user: { id: "u1", email: "ana@taller.com" } };
const ANA = { email: "ana@taller.com", nombre: "Ana", rol: "operario", modulos: ["pedidos"], activo: true };

beforeEach(() => {
  const guardado = new Map();
  vi.stubGlobal("localStorage", {
    getItem: k => (guardado.has(k) ? guardado.get(k) : null),
    setItem: (k, v) => guardado.set(k, String(v)),
    removeItem: k => guardado.delete(k),
  });
  pedidos = [];
  respuestas = {
    "grant_type=password": contesta(200, TOKEN),
    "/auth/v1/user": contesta(200, {}),
    "/auth/v1/logout": () => new Response(null, { status: 204 }),
    "taller_usuarios": contesta(200, [ANA]),
  };
  vi.stubGlobal("fetch", async (url, init = {}) => {
    pedidos.push({ url: String(url), metodo: init.method || "GET", cuerpo: init.body ? JSON.parse(init.body) : null });
    const clave = Object.keys(respuestas).find(k => String(url).includes(k));
    if (!clave) throw new Error("dirección inesperada " + url);
    return respuestas[clave]();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("entrar con correo y contraseña", () => {
  it("entra, guarda la sesión con su rol y sus módulos", async () => {
    const r = await entrarConClave("  Ana@Taller.com ", " con espacios ");
    expect(r.ok).toBe(true);
    // El correo se limpia; la contraseña va tal cual.
    expect(pedidos[0].cuerpo).toEqual({ email: "ana@taller.com", password: " con espacios " });
    expect(sesionActual().user).toMatchObject({ email: "ana@taller.com", rol: "operario", modulos: ["pedidos"] });
  });

  it("no guarda la contraseña en el teléfono", async () => {
    await entrarConClave("ana@taller.com", "secreta-123");
    expect(JSON.stringify(sesionActual())).not.toContain("secreta-123");
  });

  it("contraseña mala: lo dice en claro y no deja sesión", async () => {
    respuestas["grant_type=password"] = contesta(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    const r = await entrarConClave("ana@taller.com", "mala");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no coinciden/);
    expect(sesionActual()).toBe(null);
  });

  it("contraseña buena pero sin permiso en esta app: no entra y cierra solo esa sesión", async () => {
    respuestas["taller_usuarios"] = contesta(200, []);
    const r = await entrarConClave("otra@taller.com", "buena");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no está autorizado/);
    expect(sesionActual()).toBe(null);
    expect(pedidos.find(p => p.url.includes("/logout")).url).toContain("scope=local");
  });

  it("usuario desactivado: no entra", async () => {
    respuestas["taller_usuarios"] = contesta(200, [{ ...ANA, activo: false }]);
    expect((await entrarConClave("ana@taller.com", "buena")).ok).toBe(false);
  });

  it("sin señal: dice que no hay conexión, no que la contraseña está mala", async () => {
    respuestas["grant_type=password"] = cae;
    const r = await entrarConClave("ana@taller.com", "buena");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/No hay conexión/);
  });

  it("se va la señal a medio camino: guarda la sesión para seguir después", async () => {
    respuestas["taller_usuarios"] = cae;
    const r = await entrarConClave("ana@taller.com", "buena");
    expect(r).toMatchObject({ ok: false, sinConexion: true });
    expect(sesionActual().user.email).toBe("ana@taller.com");
  });
});

describe("crear o cambiar la contraseña", () => {
  it("la guarda con la sesión de quien entró", async () => {
    await entrarConClave("ana@taller.com", "vieja");
    expect(await cambiarClave("nueva-456")).toEqual({ ok: true });
    const p = pedidos.find(x => x.url.endsWith("/auth/v1/user"));
    expect(p.metodo).toBe("PUT");
    expect(p.cuerpo).toEqual({ password: "nueva-456" });
  });

  it("si es la misma de antes, se deja seguir", async () => {
    await entrarConClave("ana@taller.com", "vieja");
    respuestas["/auth/v1/user"] = contesta(422, { error_code: "same_password", msg: "New password should be different from the old password." });
    expect((await cambiarClave("vieja")).ok).toBe(true);
  });

  it("si es muy fácil, lo dice", async () => {
    await entrarConClave("ana@taller.com", "vieja");
    respuestas["/auth/v1/user"] = contesta(422, { error_code: "weak_password", msg: "Password should be at least 6 characters." });
    const r = await cambiarClave("123");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/muy corta o muy fácil/);
  });

  it("sin haber entrado no se puede", async () => {
    expect((await cambiarClave("nueva-456")).ok).toBe(false);
    expect(pedidos.length).toBe(0);
  });
});

describe("salir", () => {
  it("cierra solo esta sesión (no la de la app de uniformes)", async () => {
    await entrarConClave("ana@taller.com", "buena");
    await cerrarSesion();
    expect(pedidos.find(p => p.url.includes("/logout")).url).toContain("scope=local");
    expect(sesionActual()).toBe(null);
  });
});

describe("mensajes", () => {
  it("los del código siguen igual", () => {
    expect(traducirErrorAuth("otp_expired Token has expired or is invalid")).toMatch(/no es correcto o ya venció/);
    expect(traducirErrorAuth("over_email_send_rate_limit email rate limit exceeded")).toMatch(/Espere/);
  });
  it("muchos intentos con contraseña no habla de códigos", () => {
    expect(traducirErrorAuth("over_request_rate_limit Request rate limit reached")).toMatch(/muchos intentos/);
  });
});
