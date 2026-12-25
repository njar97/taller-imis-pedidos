// Switch para activar/desactivar push notifications.
// Aparece en el sidebar (admin) y en la topbar mobile.
//
// Estados:
//   - unsupported: el browser no soporta push (iOS sin PWA instalada,
//     navegador viejo) → no mostramos el switch
//   - denied: el user ya negó → mostramos un hint para arreglarlo en
//     ajustes del navegador
//   - default: nunca pidió → switch en off
//   - granted + suscrito: switch en on (verde)

import { useEffect, useState } from "react";
import {
  pushSoportado,
  estadoPermiso,
  activarPush,
  desactivarPush,
  suscripcionActiva,
} from "./lib/pushSubs.js";
import { pushToast } from "./lib/feedback.js";

export default function PushSwitch({ compact = false }) {
  const [estado, setEstado] = useState("loading"); // loading | unsupported | denied | off | on
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    let activo = true;
    (async () => {
      if (!pushSoportado) {
        if (activo) setEstado("unsupported");
        return;
      }
      const p = estadoPermiso();
      if (p === "denied") {
        if (activo) setEstado("denied");
        return;
      }
      const sub = await suscripcionActiva();
      if (activo) setEstado(sub ? "on" : "off");
    })();
    return () => { activo = false; };
  }, []);

  if (estado === "loading" || estado === "unsupported") return null;

  const onClick = async () => {
    if (trabajando) return;
    setTrabajando(true);
    try {
      if (estado === "denied") {
        pushToast("Los avisos están bloqueados. Actívelos en Ajustes del navegador → Notificaciones.", "info", 5000);
      } else if (estado === "on") {
        const ok = await desactivarPush();
        if (ok) { setEstado("off"); pushToast("Notificaciones desactivadas", "success"); }
      } else {
        const sub = await activarPush();
        if (sub) { setEstado("on"); pushToast("🔔 Notificaciones activadas", "success"); }
        else {
          const p = estadoPermiso();
          if (p === "denied") {
            setEstado("denied");
            pushToast("El permiso quedó bloqueado. Cámbielo en Ajustes → Notificaciones.", "error", 5000);
          } else {
            pushToast("No se pudo activar", "error");
          }
        }
      }
    } finally {
      setTrabajando(false);
    }
  };

  const activo = estado === "on";
  const negado = estado === "denied";

  // Barras claras (dic-2026): mismas clases que el resto del armazón.
  if (compact) {
    return (
      <button
        type="button"
        className="ti-icono-btn"
        onClick={onClick}
        disabled={trabajando}
        aria-label={activo ? "Avisos activados. Toque para apagarlos" : negado ? "Avisos bloqueados en el teléfono" : "Avisos apagados. Toque para activarlos"}
        title={negado ? "Permiso bloqueado: se cambia en los ajustes del navegador" : (activo ? "Toque para apagar los avisos" : "Toque para activar los avisos")}
        style={activo ? { background: "var(--ok-suave)", borderColor: "#bfe5cd" } : negado ? { background: "var(--alerta-suave)", borderColor: "#f2d79a" } : undefined}
      >
        {activo ? "🔔" : "🔕"}
      </button>
    );
  }

  return (
    <button
      type="button"
      className={"ti-lado-btn" + (activo ? " ok" : "")}
      onClick={onClick}
      disabled={trabajando}
      style={negado ? { background: "var(--alerta-suave)", borderColor: "#f2d79a", color: "var(--alerta)" } : undefined}
    >
      <span aria-hidden="true">{activo ? "🔔" : "🔕"}</span>
      {activo ? "Avisos activados" : negado ? "Avisos bloqueados" : "Activar avisos"}
    </button>
  );
}
