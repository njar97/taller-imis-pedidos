// Tarjeta de un pedido en la lista de confección (teléfono).
//
// Rediseño dic-2026: letra más grande, una franja de color a la izquierda que
// dice de un vistazo si va tarde (rojo) o se entrega pronto (ámbar), la fecha
// en palabras ("vie 26 dic · Mañana") y el dinero con la misma cuenta que usa
// el resto de la app (totalPedido / saldoPedido).
//
// Conserva todo lo que ya hacía: tocar la tarjeta abre el detalle, cambiar el
// estado desde la tarjeta, ver fotos, copiar para WhatsApp, editar, y el menú
// con imprimir, duplicar y eliminar.

import { EC, ESTATUS_CERRADOS } from "./lib/constants.js";
import { dinero, resumenTallas, itemsResumen, totalPedido, saldoPedido } from "./lib/dominio.js";
import { diasPara, fechaCorta, textoFaltan } from "./lib/fechas.js";
import { imgSrc } from "./lib/imagenes.js";
import { copiarWA } from "./lib/whatsapp.js";
import { TallasChips } from "./SelectorTallas.jsx";
import { SelectorEstatus, Etq } from "./lib/kit.jsx";

import { useState } from "react";

/** Etiqueta de la fecha de entrega: qué tan cerca o tarde está. */
export function EtiquetaEntrega({ fecha, cerrado }) {
  const dias = diasPara(fecha);
  if (dias === null || cerrado) return null;
  const tono = dias < 0 ? "peligro" : dias <= 2 ? "alerta" : dias <= 7 ? "info" : "";
  return <Etq tono={tono}>{textoFaltan(fecha)}</Etq>;
}

export default function CardPedido({
  p,
  esAdmin,
  onVer,
  onEditar,
  onCambiarEstatus,
  onEliminar,
  onDuplicar,
  onImprimir,
  onVerFoto,
  onEntregado,
}) {
  const total = totalPedido(p);
  const saldo = saldoPedido(p);
  const dias = diasPara(p.fechaEntrega);
  const cerrado = ESTATUS_CERRADOS.includes(p.estatus) || p.estatus === "Cotización";
  const vencido = !cerrado && dias !== null && dias < 0;
  const pronto = !cerrado && dias !== null && dias >= 0 && dias <= 2;

  const [copiado, setCopiado] = useState(false);
  const [menu, setMenu] = useState(false);
  const handleWA = () => {
    copiarWA(p, esAdmin);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2200);
  };

  const items = itemsResumen(p);
  const piezas = items.reduce((s, it) => s + (parseInt(it.qty, 10) || 0), 0);
  const tallasR = resumenTallas(p);
  const fotos = (p.imagenes || []).filter(i => imgSrc(i));
  const nFotos = fotos.length;
  const tipoIcon = p.tipoCliente === "escuela" ? "🏫" : p.tipoCliente === "empresa" ? "🏢" : "";
  const nAbonos = (p.abonos || []).length;
  const conCosturera = p.costurera && p.costurera !== "(Sin asignar)";
  const franja = vencido ? "var(--peligro)" : pronto ? "#E08A00" : (EC[p.estatus] || {}).fg || "var(--borde-fuerte)";

  return (
    <div className="ti-tarjeta card-pedido" onClick={() => onVer(p)} style={{ "--franja": franja }}>
      {/* Número + estado */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div className="ti-tarjeta-num">
          N.º <span className="ti-num">{String(p.id).padStart(4, "0")}</span> {tipoIcon}
        </div>
        <SelectorEstatus valor={p.estatus} onChange={est => onCambiarEstatus(p.id, est)} />
      </div>

      <div className="ti-tarjeta-cliente">{p.cliente || "(sin nombre)"}</div>
      {(p.nombreContacto || conCosturera) && (
        <div className="ti-tarjeta-meta">
          {p.nombreContacto ? `👤 ${p.nombreContacto}` : ""}
          {p.nombreContacto && conCosturera ? " · " : ""}
          {conCosturera ? `✂️ ${p.costurera}` : ""}
        </div>
      )}

      {(p.tipoPrenda || piezas > 0) && (
        <div className="ti-tarjeta-prenda">
          {p.tipoPrenda}
          {piezas > 0 && (
            <span style={{ color: "var(--texto-3)", fontWeight: 500 }}>
              {p.tipoPrenda ? " · " : ""}{piezas} pieza{piezas === 1 ? "" : "s"}
            </span>
          )}
        </div>
      )}

      {items.length > 0 ? (
        <div style={{ marginTop: 7 }}><TallasChips items={items} compact /></div>
      ) : tallasR ? (
        <div style={{ fontSize: 13.5, color: "#B85C00", fontWeight: 700, marginTop: 5 }}>{tallasR}</div>
      ) : null}

      {/* Entrega */}
      <div className="ti-fila" style={{ marginTop: 9 }}>
        {p.fechaEntrega ? (
          <>
            <span style={{ fontSize: 14, fontWeight: 600, color: vencido ? "var(--peligro)" : "var(--texto-2)" }}>
              📅 {fechaCorta(p.fechaEntrega)}
            </span>
            <EtiquetaEntrega fecha={p.fechaEntrega} cerrado={cerrado} />
          </>
        ) : !cerrado ? (
          <Etq>Sin fecha de entrega</Etq>
        ) : null}
        {p.tieneBordado && <Etq tono="marca">🪡 Bordado</Etq>}
      </div>

      {/* Dinero (solo administración) */}
      {esAdmin && (total > 0 || !cerrado) && (
        <div className="ti-fila" style={{ marginTop: 8 }}>
          {total > 0 ? (
            <>
              <span className="ti-dinero">{dinero(total)}</span>
              {saldo > 0.009
                ? <Etq tono="peligro">Resta {dinero(saldo)}</Etq>
                : <Etq tono="ok">Pagado</Etq>}
              {nAbonos > 0 && (
                <span style={{ fontSize: 13, color: "var(--texto-3)" }}>
                  {nAbonos} abono{nAbonos !== 1 ? "s" : ""}
                </span>
              )}
            </>
          ) : (
            <Etq tono="alerta">Sin precio</Etq>
          )}
        </div>
      )}

      {/* Fotos */}
      {nFotos > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
          {fotos.slice(0, 4).map((img, i) => (
            <img
              key={i}
              src={imgSrc(img)}
              alt=""
              loading="lazy"
              onClick={e => {
                e.stopPropagation();
                onVerFoto && onVerFoto({ imgs: fotos.map(imgSrc), idx: i });
              }}
              style={{
                width: 52, height: 52, borderRadius: 11, objectFit: "cover", background: "var(--fondo)",
                border: "1px solid var(--borde)", cursor: "zoom-in", flexShrink: 0,
              }}
            />
          ))}
          {nFotos > 4 && (
            <div style={{
              width: 52, height: 52, borderRadius: 11, background: "var(--primario-suave)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 14, color: "var(--primario-fuerte)", fontWeight: 800,
            }}>
              +{nFotos - 4}
            </div>
          )}
        </div>
      )}

      {/* Pasó la fecha: lo más probable es que ya se entregó y falta anotarlo. */}
      {vencido && onEntregado && (
        <button
          type="button"
          className="ti-btn chico bloque"
          onClick={e => { e.stopPropagation(); onEntregado(p); }}
          style={{ marginTop: 12, background: "var(--ok-suave)", borderColor: "#bfe5cd", color: "var(--ok)" }}
        >
          ✅ Ya se entregó
        </button>
      )}

      {/* Acciones */}
      <div className="ti-tarjeta-acc" onClick={e => e.stopPropagation()}>
        <button type="button" className="ti-btn chico ancho" onClick={handleWA}
          style={copiado ? { borderColor: "var(--ok)", color: "var(--ok)", background: "var(--ok-suave)" } : undefined}>
          {copiado ? "✅ Copiado" : "📋 WhatsApp"}
        </button>
        <button type="button" className="ti-btn chico suave ancho" onClick={() => onEditar(p)}>
          ✏️ Editar
        </button>
        {/* Lo demás va en un menú: con cinco botones pegados, "eliminar"
            quedaba a milímetros de "editar" y se tocaba sin querer. */}
        <div style={{ position: "relative" }}>
          <button type="button" className="ti-btn chico" aria-label="Más acciones" aria-expanded={menu}
            onClick={() => setMenu(m => !m)} style={{ width: 46, padding: 0, fontSize: 20 }}>
            ⋯
          </button>
          {menu && (
            <>
              {/* Tocar fuera cierra el menú (antes quedaba abierto). */}
              <div onClick={() => setMenu(false)} style={{ position: "fixed", inset: 0, zIndex: 19 }} />
              <div className="ti-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onImprimir(p); }}>
                  <span aria-hidden="true">🖨️</span>{esAdmin ? "Imprimir recibo" : "Imprimir hoja de taller"}
                </button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onDuplicar(p); }}>
                  <span aria-hidden="true">📑</span>Duplicar pedido
                </button>
                {esAdmin && (
                  <button type="button" role="menuitem" className="rojo" onClick={() => { setMenu(false); onEliminar(p.id); }}>
                    <span aria-hidden="true">🗑️</span>Eliminar (va a la papelera)
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
