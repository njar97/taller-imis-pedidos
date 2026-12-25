// Ventana «¿eliminar este pedido?» (solo administración).
// No se borra de verdad: pasa a la papelera y de ahí se puede recuperar.
// Aun así se pregunta, porque el pedido deja de verse en la lista.

export default function ModalConfirmarBorrar({ onCancelar, onConfirmar }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20, 12, 40, .6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 200,
        padding: 16,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="¿Eliminar este pedido?"
        style={{
          background: "var(--superficie)",
          borderRadius: 20,
          padding: "24px 20px 18px",
          maxWidth: 360,
          textAlign: "center",
          width: "100%",
          boxShadow: "var(--sombra-alta)",
        }}
      >
        <div style={{ fontSize: 40, marginBottom: 8 }} aria-hidden="true">🗑️</div>
        <h3 style={{ margin: "0 0 8px", color: "var(--marca)", fontSize: 19, fontWeight: 800 }}>
          ¿Eliminar este pedido?
        </h3>
        <p style={{ color: "var(--texto-2)", fontSize: 14.5, lineHeight: 1.4, margin: "0 0 18px" }}>
          Pasa a la papelera. Se puede deshacer en los próximos segundos o recuperar después desde «Papelera».
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="ti-btn" style={{ flex: 1 }} onClick={onCancelar}>
            No, dejarlo
          </button>
          <button type="button" className="ti-btn rojo" style={{ flex: 1 }} onClick={onConfirmar}>
            Sí, eliminar
          </button>
        </div>
      </div>
    </div>
  );
}
