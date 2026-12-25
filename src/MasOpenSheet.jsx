// Hoja "Más" (teléfono): las secciones que no caben en el menú de abajo, y al
// final lo del aparato: entrar con huella, modo nocturno y salir.
//
// No dibuja nada cuando masOpen es falso — el control vive en App.

import { idsVisibles } from "./lib/navItems.js";
import { soportaHuella, huellaActivada, activarHuella, desactivarHuella } from "./lib/biometria.js";
import { cerrarSesion } from "./lib/auth.js";
import { getTema, toggleTema } from "./lib/tema.js";
import { pushToast, pushConfirm } from "./lib/feedback.js";
import { dinero } from "./lib/dominio.js";

import { useState, useEffect } from "react";

function ItemMas({ icono, texto, activo, bloqueado, ok, globo, onClick, disabled }) {
  return (
    <button
      type="button"
      className={"ti-mas-item" + (activo ? " activo" : "") + (bloqueado ? " bloqueado" : "") + (ok ? " ok" : "")}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="ico" aria-hidden="true">{icono}</span>
      <span className="txt">{texto}</span>
      {globo > 0 && <span className="ti-globo" style={{ top: 6, right: 8 }}>{globo > 9 ? "9+" : globo}</span>}
    </button>
  );
}

export default function MasOpenSheet({
  nav,
  seccion,
  setSec,
  setMasOpen,
  setRol,
  esAdmin,
  sesionEmail,
  matAgotados = 0,
  activos,
  porCobrar,
}) {
  const visibles = idsVisibles(nav);
  const items = nav.filter(item => !visibles.includes(item.id));

  // Entrar con huella: solo se ofrece si el aparato tiene sensor.
  const [haySensor, setHaySensor] = useState(false);
  const [huellaOn, setHuellaOn] = useState(() => huellaActivada());
  const [activando, setActivando] = useState(false);
  const [tema, setTemaLocal] = useState(() => getTema());
  useEffect(() => { soportaHuella().then(setHaySensor); }, []);

  async function toggleHuella() {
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
    <div className="ti-velo" onClick={() => setMasOpen(false)}>
      <div className="ti-hoja-mas" onClick={e => e.stopPropagation()}>
        <div className="ti-asa" />
        {/* El resumen de todo el taller (confección + bordados + cuellos) que
            antes iba apretado en la barra de arriba. */}
        {activos != null && (
          <>
            <div className="ti-mas-titulo">Todo el taller</div>
            <div className="ti-lado-kpis" style={{ marginBottom: 14 }}>
              <div className="ti-kpi" style={{ cursor: "default" }}>
                <div className="n">{activos}</div>
                <div className="t">Trabajos activos</div>
              </div>
              {esAdmin && (
                <div className="ti-kpi ok" style={{ cursor: "default" }}>
                  <div className="n" style={{ fontSize: 17, lineHeight: "22px" }}>{dinero(porCobrar)}</div>
                  <div className="t">Por cobrar</div>
                </div>
              )}
            </div>
          </>
        )}
        <div className="ti-mas-titulo">Más secciones</div>
        <div className="ti-mas-grid">
          {items.map(item => {
            const bloqueado = item.pronto || (item.soloAdmin && !esAdmin);
            return (
              <ItemMas
                key={item.id}
                icono={item.icon}
                texto={item.label}
                activo={seccion === item.id}
                bloqueado={bloqueado}
                globo={item.id === "inventario" ? matAgotados : 0}
                onClick={() => {
                  if (bloqueado) return;
                  setSec(item.id);
                  setMasOpen(false);
                }}
              />
            );
          })}
        </div>

        <div className="ti-mas-titulo" style={{ marginTop: 16 }}>Este aparato</div>
        <div className="ti-mas-grid">
          {haySensor && (
            <ItemMas
              icono={activando ? "⏳" : "👆"}
              texto={huellaOn ? "Huella activada" : "Entrar con huella"}
              ok={huellaOn}
              disabled={activando}
              onClick={toggleHuella}
            />
          )}
          <ItemMas
            icono={tema === "dark" ? "☀️" : "🌙"}
            texto={tema === "dark" ? "Modo claro" : "Modo nocturno"}
            onClick={() => setTemaLocal(toggleTema())}
          />
          <ItemMas
            icono="🚪"
            texto="Salir"
            onClick={async () => {
              // Se pregunta antes: salir sin querer obliga a volver a entrar.
              const ok = await pushConfirm({ titulo: "Cerrar sesión", msg: "¿Salir de la app?", okLabel: "Sí, salir" });
              if (!ok) return;
              // Antes solo se escondía la app: al abrirla de nuevo entraba sola.
              await cerrarSesion();
              setRol(null);
              setMasOpen(false);
            }}
          />
        </div>
      </div>
    </div>
  );
}
