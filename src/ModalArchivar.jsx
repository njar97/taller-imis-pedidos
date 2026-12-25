// Ventana «¿ya se entregó este pedido?».
// Sale al tocar «✅ Ya se entregó» en un pedido con la fecha de entrega vencida.
// Tres salidas (las mismas de siempre):
//   - Sí, ya se entregó → queda Entregado con la fecha indicada
//   - Todavía no        → pasa a «Listo» para que deje de salir como vencido
//   - Recordar después  → se cierra sin cambiar nada

import { hoy } from "./lib/dominio.js";
import { fechaCorta } from "./lib/fechas.js";

const FECHA_INPUT_ID = "fecha-entrega-real";

export default function ModalArchivar({
  pedido,
  onConfirmarArchivar,
  onCambiarAListo,
  onCerrar,
}) {
  const confirmar = () => {
    const input = document.getElementById(FECHA_INPUT_ID);
    onConfirmarArchivar(input && input.value ? input.value : hoy());
  };
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20, 12, 40, .6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 300,
        padding: 16,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="¿Ya se entregó este pedido?"
        style={{
          background: "var(--superficie)",
          borderRadius: 20,
          padding: "22px 20px 18px",
          maxWidth: 420,
          width: "100%",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "var(--sombra-alta)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 38, marginBottom: 6 }} aria-hidden="true">📦</div>
          <h3 style={{ margin: "0 0 6px", color: "var(--marca)", fontSize: 19, fontWeight: 800 }}>
            ¿Ya se entregó este pedido?
          </h3>
          <p style={{ color: "var(--texto-2)", fontSize: 14.5, margin: 0, lineHeight: 1.4 }}>
            La fecha de entrega ya pasó. Si ya se entregó, se guarda como «Entregado».
          </p>
        </div>

        <div
          style={{
            background: "var(--superficie-2)",
            border: "1px solid var(--borde)",
            borderRadius: 13,
            padding: "11px 13px",
            marginBottom: 14,
          }}
        >
          <div style={{ fontWeight: 800, color: "var(--marca)", fontSize: 15.5, overflowWrap: "anywhere" }}>
            N.º {String(pedido.id).padStart(4, "0")} · {pedido.cliente}
          </div>
          {pedido.tipoPrenda && (
            <div style={{ color: "var(--texto-2)", fontSize: 14, marginTop: 2, overflowWrap: "anywhere" }}>{pedido.tipoPrenda}</div>
          )}
          <div style={{ color: "var(--peligro)", fontWeight: 700, fontSize: 14, marginTop: 3 }}>
            Debía entregarse el {fechaCorta(pedido.fechaEntrega) || pedido.fechaEntrega}
          </div>
        </div>

        <label className="ti-campo" htmlFor={FECHA_INPUT_ID} style={{ display: "block", marginBottom: 14 }}>
          <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: "var(--texto-2)", marginBottom: 5 }}>
            ¿Qué día se entregó?
          </span>
          <input type="date" id={FECHA_INPUT_ID} defaultValue={hoy()} max={hoy()} className="ti-entrada" style={{ width: "100%" }} />
        </label>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button type="button" className="ti-btn verde bloque" onClick={confirmar}>
            ✅ Sí, ya se entregó
          </button>
          <button type="button" className="ti-btn suave bloque" onClick={onCambiarAListo}>
            🕐 Todavía no: pasarlo a «Listo»
          </button>
          <button type="button" className="ti-btn fantasma bloque" onClick={onCerrar}>
            Recordar después
          </button>
        </div>
      </div>
    </div>
  );
}
