// Modal con lista de versiones anteriores de un pedido + botón
// restaurar. Sacado de DetallePedidoModal para poder usar también
// desde SeccionCotizaciones (en la card de la cotización).

import { useEffect, useState } from "react";
import { Modal } from "./lib/Modal.jsx";
import { leerVersionesDe, restaurarVersionDe } from "./lib/versiones.js";
import { pushToast, pushConfirm } from "./lib/feedback.js";

const camposClave = ["precio", "precio_t", "estatus", "cliente", "telefono", "fecha_entrega", "tallas_items", "tipo_prenda", "soporte", "tipo", "material", "notas", "descripcion", "diseño", "puntadas"];
const toCamel = s => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

// tipo: 'pedido' | 'bordado' | 'cuello'
export default function ModalVersionesPedido({ pedido, onClose, onRestaurado, tipo = "pedido" }) {
  const [versiones, setVersiones] = useState(null);
  const [restaurando, setRestaurando] = useState(false);

  useEffect(() => {
    leerVersionesDe(tipo, pedido.id).then(setVersiones);
  }, [pedido.id, tipo]);

  const restaurar = async (v) => {
    const ok = await pushConfirm({
      titulo: "Restaurar versión",
      msg: `¿Restaurar este ${tipo} al estado del ${new Date(v.creado_en).toLocaleString("es-SV")}? Lo de ahora queda guardado como otra versión, por si quiere volver.`,
      okLabel: "Sí, restaurar",
    });
    if (!ok) return;
    setRestaurando(true);
    const exito = await restaurarVersionDe(tipo, v.id, pedido.id);
    setRestaurando(false);
    if (exito) {
      pushToast("Versión restaurada. Toque 🔄 Actualizar para ver los cambios.", "success");
      if (onRestaurado) onRestaurado();
      onClose();
    } else {
      pushToast("No pude restaurar la versión", "error");
    }
  };

  return (
    <Modal title={`🕗 Versiones de ${tipo === "bordado" ? "BORD" : tipo === "cuello" ? "CUEL" : "N°"}${String(pedido.id).padStart(tipo === "pedido" ? 4 : 3, "0")}`} onClose={onClose}>
      <div style={{ fontSize: 12.5, color: "#888", marginBottom: 10 }}>
        Cada vez que se guardan cambios en este {tipo}, queda una copia automática de cómo estaba antes.
        Toque <strong>Restaurar</strong> en una versión para volver a ese estado.
      </div>
      {versiones === null && <div style={{ textAlign: "center", padding: 20, color: "#77727F" }}>⏳ Cargando...</div>}
      {versiones && versiones.length === 0 && (
        <div style={{ textAlign: "center", padding: 20, color: "#77727F", fontSize: 13 }}>
          Sin versiones anteriores. Este {tipo} es la versión actual.
        </div>
      )}
      {versiones && versiones.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 360, overflowY: "auto" }}>
          {versiones.map((v, i) => {
            const snap = v.snapshot || {};
            const fecha = new Date(v.creado_en);
            const cambios = camposClave.filter(k => {
              const a = JSON.stringify(snap[k] ?? null);
              const b = JSON.stringify(pedido[toCamel(k)] ?? snap[k] ?? null);
              return a !== b;
            });
            return (
              <div key={v.id} style={{ border: "1px solid #eee", borderRadius: 8, padding: 10, background: i === 0 ? "#FFF8E1" : "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#2C1654" }}>
                      {fecha.toLocaleString("es-SV")}
                      {i === 0 && <span style={{ marginLeft: 6, fontSize: 11, background: "#E67E22", color: "#fff", padding: "2px 6px", borderRadius: 4 }}>MÁS RECIENTE</span>}
                    </div>
                    <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>
                      Precio: <strong>${snap.precio || snap.precio_t || "0"}</strong>
                      {" · "}Estatus: <strong>{snap.estatus || "—"}</strong>
                      {tipo === "pedido" && <>{" · "}Items: <strong>{(snap.tallas_items || []).length}</strong></>}
                      {tipo === "bordado" && snap.soporte && <>{" · "}Soporte: <strong>{snap.soporte}</strong></>}
                      {tipo === "cuello" && snap.tipo && <>{" · "}Tipo: <strong>{snap.tipo}</strong></>}
                    </div>
                    {cambios.length > 0 && (
                      <div style={{ fontSize: 12, color: "#888", marginTop: 4 }}>
                        Difiere de actual en: <strong>{cambios.join(", ")}</strong>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => restaurar(v)}
                    disabled={restaurando}
                    style={{
                      padding: "6px 12px", borderRadius: 6, border: "none",
                      background: "#9B59B6", color: "#fff", cursor: "pointer",
                      fontSize: 12.5, fontWeight: 700, fontFamily: "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    🔄 Restaurar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
