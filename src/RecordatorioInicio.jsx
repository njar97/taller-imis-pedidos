// Banner de recordatorio al abrir la app. Avisa si hay pedidos que
// vencen en los próximos N días (default 7) o que ya vencieron sin
// estar archivados. Se muestra una vez por día (memoriza en
// localStorage con la fecha del último aviso).
//
// No reemplaza push notifications nativas — esto solo funciona cuando
// el user efectivamente abre la app. Para alerta proactiva con la app
// cerrada, ver el siguiente PR (Web Push con Supabase Edge Function).

import { useEffect, useState } from "react";
import { hoy, diasPara, diasDesde as diasDesdeFecha } from "./lib/fechas.js";

const LS_KEY = "TALLER_LAST_REMINDER";
const DIAS_AVISO = 7;

const hoyStr = () => hoy();

function diasHasta(fecha) {
  return diasPara(fecha);
}


// Días que una cotización puede pasar sin volverse pedido antes de que se
// pregunte si se archiva. Lo fijó Javier (24-ago-2026).
const DIAS_COTIZACION = 7;

function diasDesde(fecha) {
  return diasDesdeFecha(fecha);
}

export default function RecordatorioInicio({ pedidos, onIrAVencidos, onIrAProximos, onIrACotizaciones }) {
  const [cerrado, setCerrado] = useState(false);

  // Solo mostrar una vez por día — y solo cuando hay pedidos activos.
  // Se decide UNA vez, al abrir la app: antes se volvía a preguntar en cada
  // redibujo y, como el aviso se anota como "ya visto" apenas aparece, se
  // escondía solo al primer cambio de la pantalla (duraba un parpadeo).
  const [yaHoy] = useState(() => {
    try { return localStorage.getItem(LS_KEY) === hoyStr(); } catch { return false; }
  });

  const { vencidos, proximos, cotizacionesViejas } = (() => {
    const venc = [];
    const prox = [];
    const cots = [];
    for (const p of pedidos || []) {
      if (p.deletedAt) continue;
      if (p.esCotizacion) {
        // No se volvió pedido y ya lleva días: preguntar si se archiva.
        const d = diasDesde(p.fecha);
        if (!p.archivada && d !== null && d >= DIAS_COTIZACION) cots.push(p);
        continue;
      }
      if (["Entregado", "Cancelado"].includes(p.estatus)) continue;
      const d = diasHasta(p.fechaEntrega);
      if (d === null) continue;
      if (d < 0) venc.push(p);
      else if (d <= DIAS_AVISO) prox.push(p);
    }
    return { vencidos: venc, proximos: prox, cotizacionesViejas: cots };
  })();

  useEffect(() => {
    if (!yaHoy && (vencidos.length > 0 || proximos.length > 0 || cotizacionesViejas.length > 0)) {
      try { localStorage.setItem(LS_KEY, hoyStr()); } catch {}
    }
  }, [yaHoy, vencidos.length, proximos.length, cotizacionesViejas.length]);

  if (cerrado || yaHoy || (vencidos.length === 0 && proximos.length === 0 && cotizacionesViejas.length === 0)) return null;

  const totalAlertas = vencidos.length + proximos.length;

  const hayVencidos = vencidos.length > 0;
  const cerrar = accion => { setCerrado(true); if (accion) accion(); };

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        top: "calc(12px + env(safe-area-inset-top))",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 24px)",
        maxWidth: 480,
        background: "var(--superficie)",
        border: "1px solid var(--borde)",
        borderLeft: "6px solid " + (hayVencidos ? "var(--peligro)" : "#E08A00"),
        borderRadius: 16,
        padding: "14px 12px 14px 16px",
        zIndex: 9000,
        boxShadow: "var(--sombra-alta)",
        animation: "slideDown .3s ease-out",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: hayVencidos ? "var(--peligro)" : "var(--alerta)", marginBottom: 4 }}>
            {hayVencidos ? "⏰ Hay pedidos vencidos" : proximos.length > 0 ? "📌 Pedidos por entregar esta semana" : "🧮 Cotizaciones sin respuesta"}
          </div>
          <div style={{ fontSize: 14.5, color: "var(--texto-2)", marginBottom: 12, lineHeight: 1.45 }}>
            {hayVencidos && (
              <span><b style={{ color: "var(--peligro)" }}>{vencidos.length}</b> vencido{vencidos.length === 1 ? "" : "s"}</span>
            )}
            {hayVencidos && proximos.length > 0 && " · "}
            {proximos.length > 0 && (
              <span><b style={{ color: "var(--alerta)" }}>{proximos.length}</b> se entrega{proximos.length === 1 ? "" : "n"} en {DIAS_AVISO} días o menos</span>
            )}
            {(hayVencidos || proximos.length > 0) && cotizacionesViejas.length > 0 && " · "}
            {cotizacionesViejas.length > 0 && (
              <span><b style={{ color: "var(--primario)" }}>{cotizacionesViejas.length}</b> {cotizacionesViejas.length === 1 ? "cotización" : "cotizaciones"} sin volverse pedido</span>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {hayVencidos && (
              <button type="button" className="ti-btn chico rojo" onClick={() => cerrar(onIrAVencidos)}>
                Ver vencidos
              </button>
            )}
            {proximos.length > 0 && (
              <button type="button" className="ti-btn chico" onClick={() => cerrar(onIrAProximos)}>
                Ver en el calendario
              </button>
            )}
            {cotizacionesViejas.length > 0 && (
              <button type="button" className="ti-btn chico suave" onClick={() => cerrar(onIrACotizaciones)}>
                Revisar cotizaciones
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          className="ti-modal-cerrar"
          onClick={() => cerrar()}
          aria-label="Cerrar (vuelve a salir mañana)"
          title="Cerrar (vuelve a salir mañana)"
          style={{ width: 40, height: 40 }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
