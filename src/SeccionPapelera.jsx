// Vista de Papelera (admin). Lista registros con deleted_at != null y permite
// restaurar o borrar para siempre.
//
// En el teléfono esta pantalla estaba rota: se medía por su contenido (hasta
// 720 px) y los botones «Restaurar» quedaban fuera de la pantalla, sin forma
// de llegar a ellos ni de bajar por la lista. Ahora ocupa el ancho de la
// pantalla, baja con el dedo y cada registro trae sus botones debajo.
//
// Lazy-loaded desde main.js — no entra al bundle inicial.

import {
  dbPapelera, dbRestaurar, dbPurgar,
  dbBordPapelera, dbBordRestaurar, dbBordPurgar,
  dbCuelPapelera, dbCuelRestaurar, dbCuelPurgar,
  dbClientesPapelera, dbClientesRestaurar, dbClientesPurgar,
} from "./lib/db.js";
import { pushToast, pushConfirm } from "./lib/feedback.js";
import { Pastillas, Vacio } from "./lib/kit.jsx";

import { useState, useEffect, useCallback } from "react";

const TABS = [
  { id: "pedidos",  label: "Confección", icon: "✂️", leer: dbPapelera,         restaurar: dbRestaurar,         purgar: dbPurgar         },
  { id: "bordados", label: "Bordados",   icon: "🪡", leer: dbBordPapelera,     restaurar: dbBordRestaurar,     purgar: dbBordPurgar     },
  { id: "cuellos",  label: "Cuellos",    icon: "🧶", leer: dbCuelPapelera,     restaurar: dbCuelRestaurar,     purgar: dbCuelPurgar     },
  { id: "clientes", label: "Clientes",   icon: "👥", leer: dbClientesPapelera, restaurar: dbClientesRestaurar, purgar: dbClientesPurgar },
];

function fmtFecha(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString("es-SV", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function describir(tab, row) {
  if (tab === "pedidos" || tab === "bordados" || tab === "cuellos") {
    return `${row.cliente || "Sin cliente"}${row.tipoPrenda ? " · " + row.tipoPrenda : ""}${row.diseno ? " · " + row.diseno : ""}`;
  }
  if (tab === "clientes") {
    return `${row.nombre || "Sin nombre"}${row.telefono ? " · " + row.telefono : ""}`;
  }
  return `id ${row.id}`;
}

export default function SeccionPapelera({ onRestaurado }) {
  const [tab, setTab] = useState("pedidos");
  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(false);
  const cfg = TABS.find(t => t.id === tab);

  const cargar = useCallback(async () => {
    setCargando(true);
    setItems(await cfg.leer());
    setCargando(false);
  }, [cfg]);

  useEffect(() => { cargar(); }, [cargar]);

  const restaurar = async (id) => {
    const ok = await cfg.restaurar(id);
    if (ok) {
      pushToast("Restaurado ✓ Ya volvió a su lista.", "success");
      setItems(items.filter(r => r.id !== id));
      onRestaurado && onRestaurado(tab, id);
    }
  };

  const purgar = async (id) => {
    const conf = await pushConfirm({
      titulo: "¿Borrar para siempre?",
      msg: "Este registro ya no se va a poder recuperar. Si tiene duda, déjelo en la papelera: ahí no estorba.",
      okLabel: "Sí, borrar para siempre",
      cancelLabel: "No, dejarlo",
      danger: true,
    });
    if (!conf) return;
    const ok = await cfg.purgar(id);
    if (ok) {
      pushToast("Borrado para siempre.", "success");
      setItems(items.filter(r => r.id !== id));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%", overflow: "hidden" }}>
      <div className="ti-cab" style={{ borderBottom: "none", paddingBottom: 4 }}>
        <h1 style={{ margin: 0, color: "var(--marca)" }}>🗑️ Papelera</h1>
        <div className="ti-cab-sub">
          Lo que se elimina queda aquí guardado. Si fue un error, toque «Restaurar».
        </div>
      </div>

      <Pastillas
        items={TABS.map(t => ({ id: t.id, texto: `${t.icon} ${t.label}`, cuenta: t.id === tab && !cargando ? items.length : undefined }))}
        activa={tab}
        onElegir={setTab}
      />

      <div className="main-area" style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "12px 14px 24px" }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          {cargando ? (
            <Vacio icono="⏳" titulo="Cargando…" />
          ) : items.length === 0 ? (
            <Vacio icono="🧹" titulo="No hay nada en la papelera" detalle={`De ${cfg.label.toLowerCase()} no se ha eliminado nada.`} />
          ) : (
            items.map(r => (
              <div key={r.id} className="ti-bloque" style={{ padding: "12px 14px" }}>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: "var(--texto)", overflowWrap: "anywhere", lineHeight: 1.3 }}>
                  <span style={{ color: "var(--texto-3)", fontWeight: 700 }}>N.º {r.id}</span> · {describir(tab, r)}
                </div>
                <div style={{ fontSize: 13.5, color: "var(--texto-3)", marginTop: 3 }}>
                  Eliminado el {fmtFecha(r.deletedAt)}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <button type="button" className="ti-btn chico verde" style={{ flex: "1 1 150px" }} onClick={() => restaurar(r.id)}>
                    ↩ Restaurar
                  </button>
                  <button
                    type="button"
                    className="ti-btn chico fantasma"
                    style={{ color: "var(--peligro)" }}
                    onClick={() => purgar(r.id)}
                  >
                    Borrar para siempre
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
