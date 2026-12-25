// Barra de arriba (teléfono). Visible solo en teléfono (.ti-top en estilos.css).
// Marca del taller + quién está usando la app + estado del guardado, y a la
// derecha los tres atajos de siempre: estimador de precio, avisos y actualizar.
//
// "Por cobrar" y "activos" ya no van acá: salen en el encabezado de la pantalla
// de pedidos, que es donde se miran, con la misma cuenta que usa cada tarjeta.

import { TALLER } from "./lib/constants.js";
import PushSwitch from "./PushSwitch.jsx";

export default function TopbarMobile({
  esAdmin,
  sync,
  syncInfo,
  refrescar,
  refrescando,
  onAbrirEstimador,
}) {
  const muestraSync =
    (sync === "guardando" || sync === "cargando" || sync === "error" || sync === "error_fotos") && syncInfo;
  return (
    <div className="ti-top">
      <div className="ti-top-marca">
        <div className="ti-logo" aria-hidden="true">TI</div>
        <div style={{ minWidth: 0 }}>
          <div className="ti-top-nombre">{TALLER}</div>
          <div
            className="ti-top-sub"
            style={muestraSync ? { color: sync === "error" || sync === "error_fotos" ? "var(--peligro)" : "var(--alerta)", fontWeight: 700 } : undefined}
          >
            {muestraSync ? syncInfo.t : esAdmin ? "Administración" : "Taller"}
          </div>
        </div>
      </div>
      {onAbrirEstimador && (
        <button
          type="button"
          className="ti-icono-btn"
          onClick={onAbrirEstimador}
          aria-label="Estimador de precio"
          title="Estimador de precio"
        >
          💰
        </button>
      )}
      <PushSwitch compact />
      <button
        type="button"
        className="ti-icono-btn"
        onClick={refrescar}
        disabled={refrescando}
        aria-label="Actualizar datos"
        title="Actualizar datos"
      >
        {refrescando ? "⏳" : "🔄"}
      </button>
    </div>
  );
}
