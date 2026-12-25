// Columna de la izquierda (computadora). En teléfono se oculta por CSS (.ti-lado).
// Tres bloques:
//   1) Cabecera con el nombre del taller y si ya se guardó todo.
//   2) Lista que baja con la rueda: las secciones (recibe NAV ya filtrado por
//      rol) y, debajo, las herramientas, quién entró y «Cerrar sesión».
//   3) Pie fijo y corto: cuántos trabajos hay, cuánto falta cobrar y
//      «Actualizar datos».
// Antes el pie llevaba todos los botones y ocupaba media pantalla: en una
// computadora de pantalla baja solo se veían 7 de las 12 secciones.
//
// Las métricas (activos, porCobrar, alertaCF, matAgotados) las calcula App
// y se pasan como props.

import { TALLER } from "./lib/constants.js";
import { dinero } from "./lib/dominio.js";
import PushSwitch from "./PushSwitch.jsx";
import { soportaHuella, huellaActivada, activarHuella, desactivarHuella } from "./lib/biometria.js";
import { pushToast } from "./lib/feedback.js";

import { useState, useEffect } from "react";

// Entrar con huella (candado del aparato). Solo se ofrece si el equipo tiene
// lector (Windows Hello, huella, etc.). Queda asociado al correo de la sesión.
function BotonHuella({ sesionEmail }) {
  const [haySensor, setHaySensor] = useState(false);
  const [huellaOn, setHuellaOn] = useState(() => huellaActivada());
  const [activando, setActivando] = useState(false);
  useEffect(() => { soportaHuella().then(setHaySensor); }, []);
  if (!haySensor) return null;

  async function toggle() {
    if (huellaOn) {
      desactivarHuella();
      setHuellaOn(false);
      pushToast("Huella desactivada. Se vuelve a entrar con contraseña.", "success");
      return;
    }
    if (!sesionEmail) {
      pushToast("No hay sesión activa para asociar la huella", "error");
      return;
    }
    setActivando(true);
    const r = await activarHuella(sesionEmail);
    setActivando(false);
    if (r.ok) {
      setHuellaOn(true);
      pushToast("Huella activada 👆 Al abrir la app se entra con un toque", "success", 5000);
    } else if (!r.cancelado) {
      pushToast("No se pudo activar: " + (r.error || ""), "error", 5000);
    }
  }

  return (
    <button type="button" className={"ti-lado-btn" + (huellaOn ? " ok" : "")} onClick={toggle} disabled={activando}>
      <span aria-hidden="true">{activando ? "⏳" : "👆"}</span>
      {activando ? "Esperando el lector…" : huellaOn ? "Huella activada" : "Entrar con huella"}
    </button>
  );
}

function NavButton({ item, activo, bloqueado, matAgotados, esAdmin, onClick }) {
  return (
    <button
      type="button"
      className={"ti-lado-item" + (activo ? " activo" : "") + (bloqueado ? " bloqueado" : "")}
      aria-current={activo ? "page" : undefined}
      onClick={onClick}
    >
      <span className="ico" aria-hidden="true">{item.icon}</span>
      <span style={{ flex: 1 }}>{item.label}</span>
      {item.id === "inventario" && matAgotados > 0 && !bloqueado && (
        <span className="ti-etq peligro" title="Hay material agotado">{matAgotados}</span>
      )}
      {item.pronto && <span className="ti-etq">Pronto</span>}
      {item.soloAdmin && !esAdmin && !item.pronto && <span aria-hidden="true">🔐</span>}
    </button>
  );
}

export default function SidebarDesktop({
  esAdmin,
  sync,
  syncInfo,
  nav,
  seccion,
  setSec,
  matAgotados,
  activos,
  porCobrar,
  alertaCF,
  refrescar,
  refrescando,
  setRol,
  modoProduccion,
  setModoProduccion,
  onAbrirEstimador,
  sesionEmail,
  sesionUser,
  onCerrarSesion,
}) {
  const muestraSync =
    (sync === "ok" || sync === "error" || sync === "error_fotos" || sync === "guardando") && syncInfo;
  return (
    <aside className="ti-lado">
      <div className="ti-lado-cab">
        <div className="ti-logo" aria-hidden="true">TI</div>
        <div style={{ minWidth: 0 }}>
          <div className="ti-top-nombre">{TALLER}</div>
          <div className="ti-top-sub" style={muestraSync ? { color: syncInfo.c, fontWeight: 700 } : undefined}>
            {muestraSync ? syncInfo.t : esAdmin ? "Administración" : "Taller"}
          </div>
        </div>
      </div>

      <div className="ti-lado-nav">
        {nav.map(item => {
          const bloqueado = item.pronto || (item.soloAdmin && !esAdmin);
          return (
            <NavButton
              key={item.id}
              item={item}
              activo={seccion === item.id}
              bloqueado={bloqueado}
              matAgotados={matAgotados}
              esAdmin={esAdmin}
              onClick={() => !bloqueado && setSec(item.id)}
            />
          );
        })}

        <div className="ti-mas-titulo" style={{ margin: "16px 4px 8px" }}>Herramientas</div>
        {onAbrirEstimador && !modoProduccion && (
          <button type="button" className="ti-lado-btn" onClick={onAbrirEstimador}>
            <span aria-hidden="true">💰</span>Estimador de precio
          </button>
        )}
        {esAdmin && (
          <button
            type="button"
            className={"ti-lado-btn" + (modoProduccion ? " marcado" : "")}
            onClick={() => setModoProduccion(v => !v)}
          >
            <span aria-hidden="true">{modoProduccion ? "🔐" : "✂️"}</span>
            {modoProduccion ? "Volver a vista de administración" : "Ver como el taller"}
          </button>
        )}
        <PushSwitch />
        <BotonHuella sesionEmail={sesionEmail} />
        {sesionEmail && (
          <div style={{ margin: "10px 4px 6px", fontSize: 12.5, color: "var(--texto-3)", lineHeight: 1.35 }}>
            {sesionUser?.nombre && (
              <div style={{ color: "var(--texto)", fontWeight: 700, fontSize: 13.5 }}>{sesionUser.nombre}</div>
            )}
            <div style={{ wordBreak: "break-all" }}>{sesionEmail}</div>
            {sesionUser?.rol && (
              <div style={{ marginTop: 2 }}>
                {sesionUser.rol === "admin" ? "Administración" : "Taller"}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          className="ti-lado-btn"
          onClick={() => {
            if (onCerrarSesion) onCerrarSesion();
            setRol(null);
          }}
        >
          <span aria-hidden="true">🚪</span>Cerrar sesión
        </button>
      </div>

      <div className="ti-lado-pie">
        <div className="ti-mas-titulo" style={{ margin: "0 2px 6px" }}>Todo el taller</div>
        <div className="ti-lado-kpis">
          <div className="ti-kpi" style={{ cursor: "default" }}>
            <div className="n">{activos}</div>
            <div className="t">Activos</div>
          </div>
          {esAdmin && (
            <div className="ti-kpi ok" style={{ cursor: "default" }}>
              <div className="n">{dinero(porCobrar)}</div>
              <div className="t">Por cobrar</div>
            </div>
          )}
        </div>
        {esAdmin && alertaCF > 0 && (
          <div className="ti-aviso alerta" style={{ padding: "8px 10px", fontSize: 13 }}>
            <span className="ico" aria-hidden="true">⚠️</span>
            <div>{alertaCF} pedido{alertaCF === 1 ? "" : "s"} con crédito fiscal sin datos del cliente</div>
          </div>
        )}
        <button type="button" className="ti-lado-btn" style={{ marginBottom: 0 }} onClick={refrescar} disabled={refrescando}>
          <span aria-hidden="true">{refrescando ? "⏳" : "🔄"}</span>
          {refrescando ? "Actualizando…" : "Actualizar datos"}
        </button>
      </div>
    </aside>
  );
}
