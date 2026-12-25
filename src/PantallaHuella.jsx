// Candado de huella al abrir la app. Se muestra cuando hay sesión guardada
// Y la huella está activada: la persona toca el sensor y entra sin código.
// Salida de emergencia: "Entrar con código por correo" cierra la sesión y
// vuelve a la entrada normal (y desactiva la huella para que no la vuelva
// a pedir con la sesión nueva hasta que la reactive).

import { TALLER } from "./lib/constants.js";
import { verificarHuella, desactivarHuella } from "./lib/biometria.js";

import { useState, useEffect, useRef } from "react";

export default function PantallaHuella({ nombre, onOk, onUsarEmail }) {
  const [estado, setEstado] = useState("idle"); // idle | pidiendo | error
  const [error, setError] = useState(null);
  const intentoAuto = useRef(false);

  async function pedir() {
    setEstado("pidiendo");
    setError(null);
    const r = await verificarHuella();
    if (r.ok) { onOk(); return; }
    setEstado("error");
    setError(r.cancelado ? null : (r.error || "No se pudo comprobar la huella"));
  }

  // Primer intento automático al abrir. Si el navegador exige que la persona
  // toque algo primero (Safari), falla en silencio y queda el botón.
  useEffect(() => {
    if (intentoAuto.current) return;
    intentoAuto.current = true;
    pedir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pidiendo = estado === "pidiendo";

  return (
    <div className="ti-acceso">
      <div className="ti-acceso-cab">
        <div className="marca" aria-hidden="true">TI</div>
        <div className="nombre">{TALLER}</div>
        <div className="sub">Pedidos del taller</div>
      </div>
      <div className="ti-acceso-cuerpo">
        <div className="ti-acceso-tarjeta" style={{ textAlign: "center" }}>
          <h2>Hola{nombre ? " " + nombre.split(" ")[0] : ""}</h2>
          <p>Ponga su huella para entrar.</p>

          <button
            type="button"
            className={"ti-acceso-huella" + (pidiendo ? " pidiendo" : "")}
            onClick={pedir}
            disabled={pidiendo}
            aria-label="Entrar con huella"
          >
            {pidiendo ? "⏳" : "👆"}
          </button>
          <div style={{ fontSize: 15.5, fontWeight: 700, color: "var(--texto-2)", marginTop: 14, minHeight: 22 }}>
            {pidiendo ? "Esperando el sensor…" : "Toque el círculo para usar la huella"}
          </div>
          {error && (
            <div style={{ fontSize: 15, color: "var(--peligro)", marginTop: 6, fontWeight: 600 }}>{error}</div>
          )}

          <button
            type="button"
            className="ti-btn bloque"
            style={{ marginTop: 22 }}
            onClick={() => { desactivarHuella(); onUsarEmail(); }}
          >
            📧 Entrar con código por correo
          </button>
        </div>
      </div>
    </div>
  );
}
