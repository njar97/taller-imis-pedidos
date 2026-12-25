// Modal de detalle de un pedido de confección. Es la vista de "ver pedido"
// que se abre al tocar una card o fila. Cambios de estatus y costurera se
// guardan en caliente (callbacks). Las acciones de la izquierda (PDF,
// Imprimir, Editar) cierran el modal o navegan a otra sección.
//
// Si el pedido tiene un bordado/cuello vinculado por `confRef`, se muestra
// una tarjeta con "Ver →". Si no, una tarjeta vacía con "+ Crear" que
// arranca la captura en la sección correspondiente.

import { Modal } from "./lib/Modal.jsx";
import { SelectorEstatus, Aviso } from "./lib/kit.jsx";
import { listaCostureras, SIN_ASIGNAR } from "./lib/costureras.js";
import { fmt$, dinero, totalPedido, resumenTallas, itemsResumen, conjuntosResueltos, detalleFactura, textoFactura, carritoPedido, normNombre, sumarAbonos, abonosAnotadosSinRegistrar, montoNum } from "./lib/dominio.js";
import { fechaCorta, textoFaltan } from "./lib/fechas.js";
import { costeoPedido } from "./lib/costeo.js";
import { costoEsperado, prendaDePedido } from "./lib/recetas.js";
import { descargarICSPedido } from "./lib/calendarioICS.js";
import { pushToast, pushConfirm } from "./lib/feedback.js";
import { enviarDteEmail } from "./lib/email.js";
import { opcionesAgrupacion } from "./lib/imprimir.js";
import { imprimirCorteArmable } from "./lib/hojaCorteArmable.js";
import { imprimirHojaTaller } from "./lib/documentosProducto.js";
import { exportarExcelMedidas } from "./lib/exportarExcelMedidas.js";
import { imgSrc } from "./lib/imagenes.js";
import DesgloseEstimador from "./lib/DesgloseEstimador.jsx";
import { agruparPrendas } from "./ListaPrendas.jsx";
import { leerSnapshotReciente, limpiarSnapshot } from "./lib/edicionReciente.js";
import { generarTokenCaptura, urlCaptura } from "./lib/captura.js";
import ModalVersionesPedido from "./ModalVersionesPedido.jsx";
import PanelDocumentos from "./PanelDocumentos.jsx";
import { diagramasDePedido, techColor } from "./lib/diagrama.js";
import { dbMoldesLeer } from "./lib/db.js";
import { DesgloseTallas } from "./DesgloseTallas.jsx";
import { facetasDe, filtrarPersonas, indicesDe, ordenarPersonas, resumenPorTalla } from "./lib/personas.js";
import { useState, useMemo, useEffect, Fragment } from "react";
import {
  facturasDePedido, prepararFacturaPedido, emitirFacturaPedido, tipoSugerido, totalFacturado,
  facturasVigentes, alertasDuplicado, descripcionResumen,
  tieneTokenPuente, loginPuente, ambienteDte, setAmbienteDte,
  EMISORES, setEmisorActivo,
} from "./lib/facturacion.js";
import { dbGuardar, dbParche } from "./lib/db.js";

function StatusYCosturera({ pedido, onCambiarEstatus, onCambiarCosturera }) {
  // El estado se muestra SIEMPRE como está guardado: antes un pedido en un
  // estado que la lista no traía (los "Pendiente") salía como "Cotización".
  return (
    <div className="ti-rejilla-2" style={{ marginBottom: 14 }}>
      <div className="ti-campo">
        Estado
        <div style={{ marginTop: 4 }}>
          <SelectorEstatus grande valor={pedido.estatus} onChange={onCambiarEstatus} conCotizacion={!!pedido.esCotizacion} />
        </div>
      </div>
      <label className="ti-campo">
        Costurera
        <select
          value={pedido.costurera || SIN_ASIGNAR}
          onChange={e => onCambiarCosturera(e.target.value)}
          style={{ fontWeight: 700, color: "var(--marca)", cursor: "pointer" }}
        >
          {listaCostureras(pedido.costurera).map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
    </div>
  );
}

// Los moldes se leen una vez por sesion: son ~350 filas con su contorno y no
// cambian mientras la app esta abierta.
let _moldesCache = null;
function useMoldes() {
  const [moldes, setMoldes] = useState(_moldesCache || []);
  useEffect(() => {
    if (_moldesCache) return;
    let vivo = true;
    dbMoldesLeer()
      .then(r => { _moldesCache = r || []; if (vivo) setMoldes(_moldesCache); })
      .catch(e => console.warn("No se pudieron leer los moldes:", e.message));
    return () => { vivo = false; };
  }, []);
  return moldes;
}

function EspecsDiseno({ disenos, onVerFoto, pedido }) {
  const items = (disenos || []).filter(d => d.ubicacion);
  const moldes = useMoldes();
  // ⚠ El dibujo sale del MOLDE con que se corta, no de una silueta generica:
  // «deberia ir la realidad de donde va el diseno en cada patron, no en esa
  // camisa dibujada sin sentido» (Javier, 14-ago). Si la prenda no tiene molde
  // trazado no se dibuja nada y se avisa — un dibujo que no corresponde es peor
  // que ninguno, porque alguien se guia por el.
  const { prenda, talla, piezas } = useMemo(
    () => diagramasDePedido(disenos, moldes, {
      tipoPrenda: pedido?.tipoPrenda,
      tallas: itemsResumen(pedido || {}).map(it => it.talla).filter(Boolean),
    }),
    [disenos, moldes, pedido] // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!items.length) return null;
  // Previews reales de bordado (las que existen). Se pueden ampliar.
  const previews = items.map(d => d.disenoImg).filter(Boolean);
  return (
    <div style={{ marginTop: 12, marginBottom: 4 }}>
      <div style={{ fontSize: 12, color: "#9B59B6", fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>
        🎨 Especificaciones de diseño
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "10px 12px", background: "#faf6ff", border: "1px solid #e8d5f5", borderRadius: 10, flexWrap: "wrap" }}>
        {piezas.length > 0 ? (
          <div style={{ flexShrink: 0, display: "flex", gap: 8, flexWrap: "wrap" }}>
            {piezas.map(pz => (
              <div key={pz.rol} style={{ textAlign: "center" }}>
                <img src={pz.url} style={{ width: 108, height: "auto", borderRadius: 6, display: "block", background: "#fff" }} alt={pz.titulo} />
                <div style={{ fontSize: 11, color: "#9B59B6", fontWeight: 800, marginTop: 2 }}>{pz.titulo}</div>
              </div>
            ))}
            <div style={{ fontSize: 7, color: "#827D8A", width: "100%", textAlign: "center" }}>
              molde real · {prenda} talla {talla} · F = del escote al eje · D ← | → I (portador)
            </div>
          </div>
        ) : (
          <div style={{ flexShrink: 0, maxWidth: 150, fontSize: 12, color: "#8a6d3b", background: "#fdf6e3", border: "1px solid #f0d9a0", borderRadius: 8, padding: "8px 10px" }}>
            ⚠ Esta prenda todavía no tiene molde trazado, así que no hay dibujo.
            Las medidas de la derecha son la referencia buena.
          </div>
        )}
        <div style={{ flex: 1, minWidth: 180 }}>
          {items.map((d, i) => {
            const col = techColor(d.tecnica);
            const pIdx = d.disenoImg ? previews.indexOf(d.disenoImg) : -1;
            return (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 8 }}>
                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 15, height: 15, borderRadius: 3, background: col, color: "#fff", fontSize: 11, fontWeight: 900, flexShrink: 0, marginTop: 1 }}>{i + 1}</span>
                {d.disenoImg && (
                  <img
                    src={d.disenoImg}
                    alt={d.ubicacion || "bordado"}
                    onClick={() => onVerFoto && pIdx >= 0 && onVerFoto(previews, pIdx)}
                    style={{ width: 52, height: 40, objectFit: "contain", background: "#fff", border: "1px solid #ead9f5", borderRadius: 6, flex: "none", cursor: onVerFoto ? "zoom-in" : "default" }}
                  />
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#2C1654" }}>{d.ubicacion}</div>
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 1 }}>
                    <span style={{ background: col + "22", color: col, borderRadius: 8, padding: "1px 7px", fontSize: 12, fontWeight: 700 }}>{d.tecnica || ""}</span>
                    {d.ancho && d.alto && <span style={{ color: "#E67E22", fontWeight: 800, fontSize: 12.5 }}>{d.ancho}×{d.alto}cm</span>}
                    {d.posicionCuello && <span style={{ color: "#888", fontSize: 12 }}>↕ {d.posicionCuello}cm</span>}
                    {d.notas && <span style={{ color: "#6F6A78", fontStyle: "italic", fontSize: 12 }}>{d.notas}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ⚠ Estas cuatro NO son opcionales de adorno: las filas de costo de abajo las
// usan directo. Sin recibirlas el componente reventaba con «asignaciones is not
// defined» y se caia el detalle entero del pedido — no solo la fila de costo.
function InfoTabla({ pedido, esAdmin, asignaciones = [], inventario = [],
                     recetas = [], costosBase = [] }) {
  const total = totalPedido(pedido);
  const abonado = sumarAbonos(pedido);
  const debe = +(total - abonado).toFixed(2);
  // La fecha en palabras y qué tan cerca está ("vie 26 dic 2026 · Mañana").
  const cerradoYa = ["Entregado", "Cancelado"].includes(pedido.estatus);
  const textoEntrega = !pedido.fechaEntrega ? "" : [
    fechaCorta(pedido.fechaEntrega) || pedido.fechaEntrega,
    cerradoYa
      ? (pedido.fechaEntregaReal ? `se entregó el ${fechaCorta(pedido.fechaEntregaReal) || pedido.fechaEntregaReal}` : "")
      : textoFaltan(pedido.fechaEntrega),
  ].filter(Boolean).join(" · ");
  const filas = [
    ["Cliente",
      (pedido.tipoCliente === "escuela" ? "🏫 " :
       pedido.tipoCliente === "empresa" ? "🏢 " : "") + pedido.cliente],
    pedido.nombreContacto ? ["Contacto", pedido.nombreContacto] : null,
    ["Teléfono", pedido.telefono],
    ["Prenda", pedido.tipoPrenda],
    (() => {
      const items = itemsResumen(pedido);
      return ["Tallas", items.length ? "§chips§" : resumenTallas(pedido)];
    })(),
    pedido.personas && pedido.personas.length
      ? ["👥 Beneficiarios",
         pedido.personas.length + " persona" + (pedido.personas.length !== 1 ? "s" : "")]
      : null,
    ["Tela", pedido.tela],
    esAdmin ? ["Facturación", pedido.tipoDocumento] : null,
    esAdmin && pedido.nit ? ["NIT", pedido.nit] : null,
    // Misma cuenta que la tarjeta de la lista (totalPedido / sumarAbonos).
    esAdmin ? ["Precio", total > 0 ? dinero(total) : "Sin precio"] : null,
    esAdmin ? ["Abonado", dinero(abonado)] : null,
    esAdmin && total > 0
      ? ["Saldo", debe < -0.009 ? `Pagó ${dinero(-debe)} de más` : debe > 0.009 ? dinero(debe) : "Pagado ✓"]
      : null,
    // Costo real de insumo y margen. Sale de lo que se le asigno en la
    // pestana Inventario, no del estimador: son dos numeros distintos.
    ...(esAdmin ? (() => {
      const c = costeoPedido(pedido, asignaciones, inventario);
      if (!c.n) return [];
      // Solo desglosar cuando hay las dos cosas; "tela $0.00" no informa.
      const partes = [];
      if (c.costoTela > 0) partes.push("tela " + fmt$(c.costoTela));
      if (c.costoAvio > 0) partes.push("avíos " + fmt$(c.costoAvio));
      const detalle = partes.length > 1
        ? `${fmt$(c.costo)}  (${partes.join(" · ")})`
        : fmt$(c.costo);
      const filas = [["🧵 Costo insumo", detalle + `  · ${c.n} compra${c.n !== 1 ? "s" : ""}`]];
      if (c.hayPrecio) {
        // Sin tela asignada el margen esta inflado por definicion: decirlo
        // en vez de cantar un porcentaje que nadie deberia creer.
        filas.push(c.completo
          ? ["Margen bruto", `${fmt$(c.margen)} · ${Math.round(c.margenPct)}%`]
          : ["Margen bruto", "provisional — falta asignarle la tela"]);
      }
      return filas;
    })() : []),
    // Costo ESPERADO segun receta. Es otra cosa que el costo real: sale de
    // cuanto insumo lleva la prenda x cuantas se hicieron, no de las
    // facturas. Sirve para dos cosas: cotizar antes de comprar, y detectar
    // pedidos a los que les falta asignar compras.
    ...(esAdmin ? (() => {
      const nombre = prendaDePedido(recetas, pedido.tipoPrenda);
      if (!nombre) return [];
      const unidades = (pedido.personas || []).length
        || itemsResumen(pedido).reduce((s, it) => s + (parseInt(it.qty) || 0), 0);
      const est = costoEsperado(recetas, nombre, unidades, costosBase);
      if (!est) return [];
      const real = costeoPedido(pedido, asignaciones, inventario);
      const txt = `${fmt$(est.total)} para ${unidades} prenda${unidades !== 1 ? "s" : ""}`
        + ` · ${nombre}` + (est.incompleto ? " ⚠ receta a medias" : "");
      const filas = [["📐 Costo esperado", txt]];
      if (real.n && est.total > 0) {
        const dif = real.costo - est.total;
        filas.push(["Real vs esperado",
          `${dif >= 0 ? "+" : ""}${fmt$(dif)} (${Math.round(100 * dif / est.total)}%)`]);
      }
      return filas;
    })() : []),
    // Si la captura de medidas trae abonos por persona que nadie paso al
    // registro de pagos, el saldo de arriba esta inflado: avisarlo aqui,
    // donde se decide, y no en el recibo que ve el cliente.
    ...(esAdmin && abonosAnotadosSinRegistrar(pedido) > 0
      ? [["⚠ Sin registrar", fmt$(abonosAnotadosSinRegistrar(pedido)) + " anotados por persona no estan en el registro de pagos"]]
      : []),
    // Intermediario (solo interno, nunca sale en cotización/recibo)
    ...(esAdmin && parseFloat(pedido.comisionUnit || 0) > 0 ? (() => {
      const pzs = itemsResumen(pedido).reduce((s, it) => s + (parseInt(it.qty) || 0), 0)
        || (pedido.personas || []).length || 0;
      const com = parseFloat(pedido.comisionUnit) * pzs;
      return [
        ["🤝 Comisión interm.", `${fmt$(pedido.comisionUnit)} c/u × ${pzs} = ${fmt$(com)}`],
        ["Neto nuestro", fmt$(parseFloat(pedido.precio || 0) - com)],
      ];
    })() : []),
    esAdmin && pedido.enviarA ? ["📨 Se envía a", pedido.enviarA] : null,
    ["Entrega", textoEntrega],
    ["Notas", pedido.notas],
  ].filter(Boolean);

  return filas.map(([k, v]) => !v ? null : (
    <div
      key={k}
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "10px 0",
        borderBottom: "1px solid var(--borde)",
        gap: 12,
        flexWrap: k === "Tallas" ? "wrap" : "nowrap",
        flexDirection: k === "Tallas" ? "column" : "row",
      }}
    >
      <span
        style={{
          fontSize: 13.5,
          color: "var(--texto-3)",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        {k}
      </span>
      {k === "Tallas" && v === "§chips§" ? (
        <DesgloseTallas items={itemsResumen(pedido)} />
      ) : (
        <span style={{ fontSize: 15, color: "var(--texto)", textAlign: "right", fontWeight: 600, overflowWrap: "anywhere" }}>
          {v}
        </span>
      )}
    </div>
  ));
}

// sumarAbonos viene de dominio.js: la copia local que vivia aca no limpiaba
// el "$" de anticipos como "$335" (data real) y mostraba Abonado NaN.

// Bloque colapsado "Detalle para factura" (solo admin). Agrupa los ítems por
// producto + precio y los deja listos para copiar/pegar al emitir la factura,
// hasta que se conecte Tlacuilo. Discreto a propósito: es un <details> que
// solo se expande al tocarlo, para no sumar ruido a la vista del pedido.
function DetalleFactura({ pedido }) {
  const d = detalleFactura(pedido);
  if (!d.lineas.length && !parseFloat(pedido.precio || 0)) return null;

  const copiar = async () => {
    const txt = textoFactura(pedido);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
      } else {
        const ta = document.createElement("textarea");
        ta.value = txt;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      pushToast("Detalle de factura copiado ✓", "success");
    } catch {
      pushToast("No se pudo copiar. Mantenga el dedo sobre el texto para seleccionarlo.", "error");
    }
  };

  const th = { padding: "2px 4px", fontWeight: 700, color: "#77727F" };
  const td = { padding: "4px" };
  const fila = { display: "flex", justifyContent: "space-between" };

  return (
    <details open style={{ marginTop: 6, borderTop: "1px solid #f0f0f0", paddingTop: 8 }}>
      <summary
        style={{
          fontSize: 13,
          color: "#9a8",
          fontWeight: 700,
          cursor: "pointer",
          userSelect: "none",
        }}
      >
        🧾 Detalle para factura
      </summary>
      <div
        style={{
          marginTop: 8,
          background: "#fafafa",
          border: "1px solid #eee",
          borderRadius: 8,
          padding: 10,
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th style={th}>Cant</th>
              <th style={th}>Descripción</th>
              <th style={{ ...th, textAlign: "right" }}>P.Unit</th>
              <th style={{ ...th, textAlign: "right" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {d.lineas.map((l, i) => (
              <tr key={i} style={{ borderTop: "1px solid #f0f0f0" }}>
                <td style={{ ...td, fontWeight: 700 }}>{l.qty}</td>
                <td style={td}>{l.tipo}</td>
                <td style={{ ...td, textAlign: "right" }}>{l.precio != null ? fmt$(l.precio) : "—"}</td>
                <td style={{ ...td, textAlign: "right" }}>{l.subtotal != null ? fmt$(l.subtotal) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div
          style={{
            marginTop: 8,
            paddingTop: 8,
            borderTop: "1px solid #e8e8e8",
            fontSize: 13,
            color: "#333",
          }}
        >
          <div style={fila}><span style={{ color: "#888" }}>Gravado</span><span>{fmt$(d.gravado)}</span></div>
          <div style={fila}><span style={{ color: "#888" }}>IVA 13%</span><span>{fmt$(d.iva)}</span></div>
          <div style={{ ...fila, fontWeight: 800 }}><span>Total (IVA incl.)</span><span>{fmt$(d.total)}</span></div>
        </div>
        {d.descuadre && (
          <div style={{ marginTop: 6, fontSize: 12.5, color: "#b8860b" }}>
            ⚠ La suma de líneas ({fmt$(d.sumaLineas)}) no coincide con el precio del pedido ({fmt$(d.total)}).
          </div>
        )}
        <button
          onClick={copiar}
          style={{
            marginTop: 10,
            width: "100%",
            padding: "8px 10px",
            border: "1px solid #ddd",
            borderRadius: 8,
            background: "#fff",
            color: "#444",
            fontWeight: 700,
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          📋 Copiar detalle
        </button>
        <FacturaElectronica pedido={pedido} />
      </div>
    </details>
  );
}

// Una factura ya emitida. Muestra lo que hace falta para reconocerla y para
// reclamar: si está anulada, cuándo se emitió, y los dos códigos que pide
// Hacienda — el de generación (el que sirve para verificar) y el sello, ambos
// copiables de un toque, porque a mano son imposibles de dictar.
function FichaFactura({ f, correoCliente }) {
  // Una invalidación queda como "INVALIDADO <fecha>" (así la escriben el puente
  // y el registro central); solo se miraba "ANULAD…" y la factura invalidada
  // seguía saliendo como vigente en la ficha.
  const anulada = /^(ANULAD|INVALID)/.test((f.estado || "").toUpperCase());
  const fechaAnulacion = ((f.estado || "").match(/\d{4}-\d{2}-\d{2}/) || [])[0];
  const [enviando, setEnviando] = useState(false);
  const [enviadoA, setEnviadoA] = useState(f.enviado_a || null);
  const ident = f.dte_json?.identificacion || {};
  // El DTE manda: la consulta pública de Hacienda valida contra SU fecEmi, que
  // no siempre cae el mismo día que el registro local.
  const fecEmi = ident.fecEmi || (f.creado_en || "").slice(0, 10);
  const emitido = f.creado_en
    ? new Date(f.creado_en).toLocaleString("es-SV", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      })
    : null;

  const copiar = async (valor, que) => {
    try {
      await navigator.clipboard.writeText(valor);
      pushToast(`${que} copiado ✓`, "success", 2000);
    } catch {
      pushToast("No se pudo copiar. Mantenga el dedo sobre el texto para seleccionarlo.", "error");
    }
  };

  const col = anulada ? "#8a1c1c" : "#2e5f38";
  const chip = {
    fontSize: 11, fontWeight: 800, padding: "1px 6px", borderRadius: 10,
    background: anulada ? "#f8d7da" : "#d4edda", color: col,
  };
  const codigo = {
    fontFamily: "monospace", fontSize: 12, wordBreak: "break-all", flex: 1,
  };
  const btnCopiar = {
    border: "none", background: "transparent", cursor: "pointer",
    fontSize: 13, padding: "0 2px", color: col,
  };

  return (
    <div style={{
      fontSize: 12.5, background: anulada ? "#fdf3f3" : "#f0f9f1",
      border: `1px solid ${anulada ? "#f0c8c8" : "#d4ead7"}`,
      borderRadius: 7, padding: "7px 9px", marginBottom: 6, color: col,
      opacity: anulada ? 0.85 : 1,
    }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontWeight: 700, textDecoration: anulada ? "line-through" : "none" }}>
          {f.tipo_dte === "03" ? "CCF" : "FC"} {f.numero_control || "(sin nº control)"}
        </span>
        {/* Quién emitió: con dos empresas facturando, hay que verlo de un vistazo. */}
        {f.nit_emisor && (
          <span style={{ ...chip, background: "#e8eef7", color: "#1a3c6e" }}>
            {Object.values(EMISORES).find(e => e.nit === f.nit_emisor)?.etiqueta || f.nit_emisor}
          </span>
        )}
        {f.total != null && <span style={{ fontWeight: 700 }}>{fmt$(f.total)}</span>}
        {anulada && <span style={chip}>ANULADA</span>}
        {f.ambiente === "00" && <span style={chip}>PRUEBAS</span>}
      </div>

      {emitido && <div style={{ marginTop: 2 }}>Emitida el {emitido}</div>}
      {anulada && (
        <div style={{ fontWeight: 700 }}>Invalidada ante Hacienda{fechaAnulacion ? ` el ${fechaAnulacion}` : ""}</div>
      )}

      {f.codigo_generacion && (
        <div style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 4 }}>
          <span style={codigo}>Cód. generación: {f.codigo_generacion}</span>
          <button onClick={() => copiar(f.codigo_generacion, "Código de generación")}
            style={btnCopiar} title="Copiar el código de generación">📋</button>
        </div>
      )}
      {f.sello && (
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <span style={codigo}>Sello: {f.sello}</span>
          <button onClick={() => copiar(f.sello, "Sello")}
            style={btnCopiar} title="Copiar el sello">📋</button>
        </div>
      )}

      {f.codigo_generacion && (
        <a href={`https://emisor-imis.duckdns.org/dte/${f.codigo_generacion}`}
          target="_blank" rel="noreferrer"
          style={{
            display: "block", textAlign: "center", marginTop: 7, padding: "9px 10px",
            borderRadius: 8, background: anulada ? "#8a1c1c" : "#1B6B4A",
            color: "#fff", fontWeight: 700, textDecoration: "none", fontSize: 13,
          }}>
          📄 Ver factura · PDF · enviar al cliente
        </a>
      )}

      {/* Reenvío: el cliente pierde el correo, cambia de contador, o la
          factura se emitió antes de tener su dirección. Manda PDF + JSON. */}
      {f.dte_json && (correoCliente || enviadoA) && (
        <button
          disabled={enviando}
          onClick={async () => {
            const dest = correoCliente || (Array.isArray(enviadoA) ? enviadoA.join(", ") : enviadoA);
            // Confirmación previa indicando el correo destino
            const ok = await pushConfirm({
              titulo: enviadoA ? "Reenviar factura" : "Enviar factura",
              msg: `¿Enviar factura electrónica (PDF + JSON) a ${dest}?`,
              okLabel: "Sí, enviar",
            });
            if (!ok) return;
            setEnviando(true);
            const r = await enviarDteEmail({
              facturaId: f.id,
              codigoGeneracion: f.codigo_generacion,
              destinatarios: correoCliente ? [correoCliente] : undefined,
            });
            setEnviando(false);
            if (r.ok) {
              setEnviadoA(r.destinatarios);
              pushToast(`✉ Enviada a ${(r.destinatarios || []).join(", ")}`, "success", 5000);
            } else {
              pushToast(r.error || "No se pudo enviar", "error", 8000);
            }
          }}
          style={{
            width: "100%", marginTop: 6, padding: "8px 10px", borderRadius: 8,
            border: `1.5px solid ${col}`, background: "#fff", color: col,
            fontWeight: 700, fontSize: 13, cursor: enviando ? "wait" : "pointer",
          }}>
          {enviando ? "Enviando…" : enviadoA ? "✉ Reenviar por correo" : "✉ Enviar al cliente (PDF + JSON)"}
        </button>
      )}
      {enviadoA && (
        <div style={{ marginTop: 3, fontSize: 12 }}>Enviada a {[].concat(enviadoA).join(", ")}</div>
      )}

      <div style={{ display: "flex", gap: 10, marginTop: 5, flexWrap: "wrap" }}>
        {f.dte_json && (
          <a href={"data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(f.dte_json, null, 2))}
            download={`${f.numero_control || f.codigo_generacion}.json`}
            style={{ color: col, fontWeight: 700 }}>
            ⬇ JSON
          </a>
        )}
        {f.codigo_generacion && (
          <a href={`https://admin.factura.gob.sv/consultaPublica?ambiente=${f.ambiente}` +
                `&codGen=${f.codigo_generacion}&fechaEmi=${fecEmi}`}
            target="_blank" rel="noreferrer" style={{ color: col, fontWeight: 700 }}>
            🔎 Verificar en Hacienda
          </a>
        )}
      </div>
    </div>
  );
}

// Emisión de la factura electrónica (DTE) vía puente MH. Muestra las facturas
// ya emitidas del pedido y el botón para emitir. La primera vez pide conectar
// con el usuario/contraseña de Tlacuilo (token de larga duración del bridge).
function FacturaElectronica({ pedido }) {
  const [facturas, setFacturas] = useState([]);
  const [emitiendo, setEmitiendo] = useState(false);
  const [pideLogin, setPideLogin] = useState(false);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  // Quién emite, contra qué ambiente y qué documento: se eligen a propósito y
  // se ven siempre. El tipo arranca en lo que pide la ficha del pedido, pero se
  // puede cambiar acá — CCF y consumidor final son los dos casos de todos los días.
  // El emisor viene del pedido (elegido al capturarlo). Si el pedido NO lo
  // trae (los viejos y los que entran por fuera de la app: 118 de 135 al
  // 25-dic-2026) no se asume nada y hay que elegirlo acá. Antes se tomaba "el
  // último que se usó en este aparato" y así salió una factura con el NIT de
  // la otra empresa, que hubo que invalidar.
  const [emisor, setEmisor] = useState(() => {
    const k = EMISORES[pedido.emisor] ? pedido.emisor : "";
    if (k) setEmisorActivo(k);
    return k;
  });
  // Cuando la suma de las prendas no es el precio del pedido hay que decir, a
  // propósito, por cuál de los dos montos sale la factura.
  const [aceptaSuma, setAceptaSuma] = useState(false);
  const [ambiente, setAmbiente] = useState(ambienteDte);
  const sugerido = tipoSugerido(pedido);
  const [tipo, setTipo] = useState(sugerido);

  // carritoPedido() trae las TRES canastas del pedido: lo facturable (igual
  // que antes), lo marcado "pago aparte" (personas noFactura) y lo que se
  // produce sin precio propio. Antes el clasificador solo miraba la primera:
  // un pedido con todo en "aparte" o sin nada cargado (solo el precio final,
  // como los delantales con "Talla única - 100 unidades" en texto libre)
  // salía con la lista vacía y el botón moría con "no tiene ítems".
  const carrito = useMemo(() => carritoPedido(pedido), [pedido]);
  const d = carrito.factura;

  // Catálogo de líneas elegibles para "Elegir ítems", normalizado desde las
  // tres canastas. `precioBase`/`qtyBase` son el punto de partida; el usuario
  // puede editarlos (por eso NO son el valor final — ver `estadoDe`).
  const candidatos = useMemo(() => {
    const list = [];
    carrito.factura.lineas.forEach((l, i) => list.push({
      key: `f:${i}`, origen: "factura", tipo: l.tipo,
      precioBase: l.precio, qtyBase: l.qty, defaultChecked: true,
    }));
    carrito.aparte.lineas.forEach((l, i) => list.push({
      key: `a:${i}`, origen: "aparte", tipo: l.tipo + (l.talla ? ` (${l.talla})` : ""),
      precioBase: l.precio, qtyBase: l.qty, defaultChecked: false,
    }));
    carrito.sinPrecio.forEach((c, i) => list.push({
      key: `s:${i}`, origen: "sinPrecio", tipo: c.nombre + (c.talla ? ` (${c.talla})` : ""),
      precioBase: null, qtyBase: c.qty, defaultChecked: false,
    }));
    return list;
  }, [carrito]);
  const sinCandidatos = candidatos.length === 0;

  // Qué se factura: todo el carrito (default), una selección de líneas —para
  // dividir el pedido, incluir algo de pago aparte, o agregar una línea que no
  // existe como ítem—, o un anticipo por un monto libre. Si el pedido no tiene
  // NADA elegible (ver sinCandidatos) no hay "todo" ni "elegir" posibles: el
  // único camino es facturar por el monto total, con descripción libre.
  const [modo, setModo] = useState(() => (candidatos.length ? "todo" : "anticipo"));
  // Overrides sobre los defaults de cada candidato (si el usuario lo tocó).
  // Sparse a propósito: lo que no se tocó sigue el default sin copiar nada.
  const [overrides, setOverrides] = useState(() => new Map());
  const [lineasManuales, setLineasManuales] = useState([]);
  const [montoAnticipo, setMontoAnticipo] = useState("");
  const [notaAnticipo, setNotaAnticipo] = useState("");

  // Si se abre otro pedido reusando el mismo componente, no arrastrar la
  // selección del anterior.
  useEffect(() => {
    setOverrides(new Map());
    setLineasManuales([]);
    setMontoAnticipo("");
    setNotaAnticipo("");
    setAceptaSuma(false);
    setModo(candidatos.length ? "todo" : "anticipo");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido.id]);

  // Si el pedido no tiene nada elegible, prellenar el monto con el precio del
  // pedido — así "Facturar por el total" arranca listo en vez de en $0.00.
  useEffect(() => {
    if (sinCandidatos && !montoAnticipo && d.total > 0) setMontoAnticipo(String(d.total));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinCandidatos, pedido.id]);

  const estadoDe = (cand) => {
    const ov = overrides.get(cand.key) || {};
    return {
      incluido: ov.incluido ?? cand.defaultChecked,
      qty: ov.qty ?? cand.qtyBase,
      precio: ov.precio ?? cand.precioBase,
    };
  };
  const setOverride = (key, campo, valor) => setOverrides(m => {
    const n = new Map(m);
    n.set(key, { ...(n.get(key) || {}), [campo]: valor });
    return n;
  });

  const agregarLineaManual = () => setLineasManuales(ls =>
    [...ls, { id: `m${ls.length}_${Date.now()}`, desc: "", qty: 1, precio: "" }]);
  const quitarLineaManual = (id) => setLineasManuales(ls => ls.filter(l => l.id !== id));
  const cambiarLineaManual = (id, campo, valor) =>
    setLineasManuales(ls => ls.map(l => l.id === id ? { ...l, [campo]: valor } : l));

  // Datos fiscales del cliente, editables en el momento de facturar — arrancan
  // en lo que ya tiene guardado el pedido, pero se pueden corregir sin ir al
  // formulario. "Guardar" los deja también en el pedido para la próxima vez.
  const [cliNombre, setCliNombre] = useState(pedido.razonSocial || "");
  const [cliNit, setCliNit] = useState(pedido.nit || "");
  const [cliNrc, setCliNrc] = useState(pedido.nrc || "");
  const [cliDir, setCliDir] = useState(pedido.dirFiscal || "");
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const clienteEditado =
    cliNombre !== (pedido.razonSocial || "") || cliNit !== (pedido.nit || "") ||
    cliNrc !== (pedido.nrc || "") || cliDir !== (pedido.dirFiscal || "");

  useEffect(() => {
    facturasDePedido(pedido.id).then(setFacturas);
  }, [pedido.id, emisor]);

  // Cambiarlo acá también lo deja en el pedido: la próxima vez sale igual.
  const cambiarEmisor = async (k) => {
    setEmisorActivo(k); setEmisor(k);
    if (k !== pedido.emisor) {
      const ok = await dbParche(pedido.id, { emisor: k });
      if (ok) pedido.emisor = k;
    }
  };
  const cambiarAmbiente = (a) => { setAmbienteDte(a); setAmbiente(a); };

  const { facturado, saldo } = totalFacturado(facturas, d.total);

  // De las 3 canastas, solo entran a la factura las marcadas E incluidas —
  // marcar sin precio (canasta "sin precio") no alcanza: hay que escribirlo.
  const lineasDeCandidatos = candidatos
    .map(c => ({ c, est: estadoDe(c) }))
    .filter(({ est }) => est.incluido && est.precio > 0 && est.qty > 0)
    .map(({ c, est }) => ({ tipo: c.tipo, precio: Number(est.precio), qty: Number(est.qty) }));
  const lineasDeManuales = lineasManuales
    .filter(l => l.desc.trim() && Number(l.precio) > 0 && Number(l.qty) > 0)
    .map(l => ({ tipo: l.desc.trim(), precio: Number(l.precio), qty: Number(l.qty) }));

  const lineasElegidas = modo === "elegir" ? [...lineasDeCandidatos, ...lineasDeManuales] : null;

  const modosDisponibles = [
    ...(carrito.factura.lineas.length ? [["todo", "Todo el carrito"]] : []),
    ...(candidatos.length ? [["elegir", "Elegir ítems"]] : []),
    ["anticipo", sinCandidatos ? "Facturar por el total" : "Anticipo"],
  ];

  const opcionesEmision = () => ({
    tipo,
    receptor: { razonSocial: cliNombre, nit: cliNit, nrc: cliNrc, dirFiscal: cliDir },
    lineas: lineasElegidas,
    anticipo: modo === "anticipo" ? { monto: montoNum(montoAnticipo), nota: notaAnticipo } : null,
  });

  const guardarCliente = async () => {
    setGuardandoCliente(true);
    // Solo las cuatro columnas: no pisa el resto de la fila.
    const ok = await dbParche(pedido.id, { razonSocial: cliNombre, nit: cliNit, nrc: cliNrc, dirFiscal: cliDir });
    if (ok) {
      // Mutar el pedido en memoria para que el cambio sobreviva a reaperturas
      // del modal sin esperar a que se recargue toda la lista (mismo patrón
      // que ya usa el link de captura de medidas, más abajo en este archivo).
      pedido.razonSocial = cliNombre; pedido.nit = cliNit; pedido.nrc = cliNrc; pedido.dirFiscal = cliDir;
      pushToast("Datos del cliente guardados en el pedido ✓", "success");
    }
    setGuardandoCliente(false);
  };

  const sinQueFacturar =
    modo === "elegir" ? !(lineasElegidas && lineasElegidas.length) :
    modo === "anticipo" ? !(montoNum(montoAnticipo) > 0) :
    false;

  // El precio del pedido y la suma de las prendas no coinciden: no se emite
  // hasta que se elija por cuál monto. (Tres facturas se invalidaron por
  // esto en 2026; una por 3 centavos de redondeo.)
  const hayDescuadre = modo === "todo" && d.descuadre;
  const faltaElegirMonto = hayDescuadre && !aceptaSuma;
  const facturarPrecioDelPedido = () => {
    setModo("anticipo");
    setMontoAnticipo(String(d.total));
    setNotaAnticipo(descripcionResumen(pedido, d));
  };
  const noSePuedeEmitir = sinQueFacturar || !emisor || faltaElegirMonto;

  const emitir = async () => {
    if (!emisor) { pushToast("Elija primero quién factura (en «Emite»).", "error", 6000); return; }
    // Lo que se ve elegido es lo que emite: el emisor "activo" se guarda por
    // aparato y otra ventana pudo haberlo cambiado.
    setEmisorActivo(emisor);
    const opciones = opcionesEmision();
    const prep = prepararFacturaPedido(pedido, opciones);
    if (!prep.ok) { pushToast(prep.error, "error"); return; }
    if (!tieneTokenPuente()) { setPideLogin(true); return; }

    const amb = ambienteDte();
    const real = amb === "01";
    const emi = EMISORES[emisor];

    // Candado de factura repetida (solo para las reales).
    if (real) {
      const alertas = alertasDuplicado(facturas, prep.total, d.total);
      if (alertas.length) {
        const seguir = await pushConfirm({
          titulo: "¿Emitir OTRA factura de este pedido?",
          msg: (
            <div>
              {alertas.map((al, i) => <div key={i} style={{ marginBottom: 6 }}>⚠ {al}</div>)}
              <div style={{ marginTop: 10 }}>
                Si la anterior salió mal, lo que toca es invalidarla, no emitir otra encima.
                Siga solo si este es un cobro distinto.
              </div>
            </div>
          ),
          okLabel: "Sí, es otro cobro",
          cancelLabel: "No, revisar",
          danger: true,
        });
        if (!seguir) return;
      }
    }

    const tipoTxt = prep.tipo === "03" ? "Crédito Fiscal (CCF)" : "Factura (consumidor final)";
    const lineasMsg = [
      `Emite: ${emi.etiqueta} — NIT ${emi.nit}`,
      `${tipoTxt} por ${fmt$(prep.total)}`,
      prep.receptor.nombre ? `Cliente: ${prep.receptor.nombre}${prep.receptor.nit ? ` (NIT ${prep.receptor.nit})` : ""}` : null,
      real
        ? "⚠ Es una factura REAL: se envía a Hacienda y no se puede borrar (solo invalidar, y lo mejor es hacerlo el mismo día)."
        : "🧪 Es una PRUEBA: no vale ante Hacienda.",
      ...prep.avisos.map(av => `⚠ ${av}`),
    ].filter(Boolean);

    const ok = await pushConfirm({
      titulo: real ? "Emitir factura REAL ante Hacienda" : "Emitir factura de PRUEBA",
      msg: <div>{lineasMsg.map((l, i) => <div key={i} style={{ marginBottom: 5 }}>{l}</div>)}</div>,
      okLabel: real ? "Sí, emitir a Hacienda" : "Emitir la prueba",
    });
    if (!ok) return;

    setEmitiendo(true);
    try {
      const reg = await emitirFacturaPedido(pedido, opciones);
      // La hora de emisión sirve al candado de "se emitió otra hace minutos".
      setFacturas(f => [{ ...reg, creado_en: reg.creado_en || new Date().toISOString() }, ...f]);
      if (String(reg.ambiente) === "01")
        pushToast(`✅ Factura sellada por Hacienda — ${reg.numero_control}`, "success", 7000);
      else
        pushToast(`🧪 Factura de PRUEBA emitida (${reg.numero_control}). No vale ante Hacienda: para la real, cambie «Ambiente» a Producción.`, "info", 10000);
      if (reg._sinRegistro)
        pushToast("⚠ La factura se selló pero NO se pudo registrar en la app. Anote el número de control.", "error", 12000);
      if (reg._correoEnviadoA)
        pushToast(`✉ Factura enviada a ${reg._correoEnviadoA} (PDF + JSON)`, "success", 6000);
      else if (reg._correoError)
        pushToast(`No se pudo mandar por correo: ${reg._correoError}. Se puede reenviar desde la ficha de la factura.`, "error", 9000);
      else if (!pedido.correo)
        pushToast("El cliente no tiene correo: la factura NO se envió. Agregue el correo y reenvíela desde la ficha.", "info", 8000);
      if (modo === "anticipo") { setMontoAnticipo(""); setNotaAnticipo(""); }
      setAceptaSuma(false);
    } catch (e) {
      pushToast(e.message, "error", 8000);
      if (!tieneTokenPuente()) setPideLogin(true);
    } finally {
      setEmitiendo(false);
    }
  };

  const conectar = async () => {
    try {
      await loginPuente(user.trim(), pass);
      setPideLogin(false); setPass("");
      pushToast("Conectado al emisor ✓ Ya puede emitir.", "success");
    } catch (e) {
      pushToast(e.message, "error");
    }
  };

  const inp = {
    width: "100%", padding: "10px 11px", borderRadius: 10, minHeight: 44,
    border: "1.5px solid var(--borde-fuerte)", fontSize: 15, boxSizing: "border-box",
    background: "var(--superficie)", color: "var(--texto)",
  };
  const etiqueta = { fontSize: 13, fontWeight: 700, color: "var(--texto-2)" };

  return (
    <div style={{ marginTop: 10, borderTop: "1px dashed #e0e0e0", paddingTop: 10 }}>
      {facturas.map((f, i) => <FichaFactura key={i} f={f} correoCliente={pedido.correo} />)}
      {(facturas.length > 0 || d.total > 0) && (
        <div style={{
          fontSize: 14, fontWeight: 600, marginBottom: 10, padding: "9px 12px", borderRadius: 10,
          background: saldo != null && saldo < -0.01 ? "var(--peligro-suave)" : saldo != null && saldo <= 0.01 ? "var(--ok-suave)" : "var(--fondo)",
          color: saldo != null && saldo < -0.01 ? "var(--peligro)" : saldo != null && saldo <= 0.01 ? "var(--ok)" : "var(--texto-2)",
        }}>
          Ya facturado {fmt$(facturado)} de {fmt$(d.total)}
          {saldo != null && ` · Falta facturar ${fmt$(Math.max(saldo, 0))}`}
          {saldo != null && saldo < -0.01 && ` (facturado de más por ${fmt$(-saldo)})`}
        </div>
      )}
      {pideLogin ? (
        <div style={{ display: "grid", gap: 6 }}>
          <div style={{ fontSize: 14, color: "var(--texto-2)" }}>
            Para facturar hay que conectar este aparato con el emisor (usuario de Tlacuilo). Se hace una sola vez:
          </div>
          <input style={inp} placeholder="Usuario o correo" value={user}
            onChange={e => setUser(e.target.value)} autoComplete="off" />
          <input style={inp} placeholder="Contraseña" type="password" value={pass}
            onChange={e => setPass(e.target.value)} autoComplete="off"
            onKeyDown={e => { if (e.key === "Enter" && user && pass) conectar(); }} />
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="ti-btn verde ancho" onClick={conectar} disabled={!user || !pass}>
              Conectar
            </button>
            <button type="button" className="ti-btn" onClick={() => setPideLogin(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
            <label style={{ flex: "1 1 230px", ...etiqueta, color: emisor ? etiqueta.color : "var(--peligro)" }}>
              {emisor ? "Emite" : "Emite — elija quién factura"}
              <select value={emisor} onChange={e => e.target.value && cambiarEmisor(e.target.value)}
                style={{ ...inp, marginTop: 3, fontWeight: 700, borderColor: emisor ? "var(--borde-fuerte)" : "var(--peligro)", background: emisor ? "var(--superficie)" : "var(--peligro-suave)" }}>
                {!emisor && <option value="">— Elija la empresa —</option>}
                {Object.entries(EMISORES).map(([k, v]) =>
                  <option key={k} value={k}>{v.etiqueta}</option>)}
              </select>
            </label>
            <label style={{ flex: "1 1 230px", ...etiqueta }}>
              Ambiente
              <select value={ambiente} onChange={async e => {
                const val = e.target.value;
                // Confirmación para evitar emisiones accidentales en producción con validez legal
                if (val === "01") {
                  const ok = await pushConfirm({
                    titulo: "Cambiar a PRODUCCIÓN",
                    msg: "¿Pasar a PRODUCCIÓN? Las facturas que se emitan serán reales y tendrán validez legal ante Hacienda.",
                    okLabel: "Sí, cambiar a Producción",
                  });
                  if (!ok) {
                    e.target.value = ambiente;
                    return;
                  }
                }
                cambiarAmbiente(val);
              }}
                style={{
                  ...inp, marginTop: 3, fontWeight: 700,
                  color: ambiente === "01" ? "var(--peligro)" : "var(--alerta)",
                }}>
                <option value="00">Pruebas (no vale ante Hacienda)</option>
                <option value="01">PRODUCCIÓN — real</option>
              </select>
            </label>
            <label style={{ flex: "1 1 100%", ...etiqueta }}>
              Documento
              <select value={tipo} onChange={e => setTipo(e.target.value)}
                style={{ ...inp, marginTop: 3 }}>
                <option value="01">Factura — consumidor final</option>
                <option value="03">Crédito Fiscal (CCF)</option>
              </select>
            </label>
          </div>
          {tipo !== sugerido && (
            <Aviso tono="alerta">
              El pedido pide {sugerido === "03" ? "Crédito Fiscal" : "Factura de consumidor final"} y
              se va a emitir {tipo === "03" ? "Crédito Fiscal" : "Factura de consumidor final"}.
            </Aviso>
          )}
          {ambiente !== "01" && (
            <Aviso tono="alerta" icono="🧪">
              Está en modo <b>PRUEBAS</b>: lo que emita aquí no vale ante Hacienda. Para facturar de verdad,
              cambie «Ambiente» a Producción.
            </Aviso>
          )}

          <div style={{
            background: "var(--superficie-2)", border: "1px solid var(--borde)", borderRadius: 12,
            padding: 12, marginBottom: 10,
          }}>
            <div className="ti-bloque-t">Datos fiscales del cliente</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <label style={{ gridColumn: "1 / -1", ...etiqueta }}>
                Nombre / Razón social
                <input style={{ ...inp, marginTop: 2 }} value={cliNombre}
                  onChange={e => setCliNombre(e.target.value)}
                  placeholder={pedido.cliente || "Consumidor final"} />
              </label>
              <label style={etiqueta}>
                NIT
                <input style={{ ...inp, marginTop: 2 }} value={cliNit}
                  onChange={e => setCliNit(e.target.value)} />
              </label>
              <label style={etiqueta}>
                NRC
                <input style={{ ...inp, marginTop: 2 }} value={cliNrc}
                  onChange={e => setCliNrc(e.target.value)} />
              </label>
              <label style={{ gridColumn: "1 / -1", ...etiqueta }}>
                Dirección fiscal
                <input style={{ ...inp, marginTop: 2 }} value={cliDir}
                  onChange={e => setCliDir(e.target.value)} />
              </label>
            </div>
            {clienteEditado && (
              <button type="button" className="ti-btn chico bloque" onClick={guardarCliente} disabled={guardandoCliente}
                style={{ marginTop: 8, borderColor: "var(--ok)", color: "var(--ok)" }}>
                {guardandoCliente ? "Guardando…" : "💾 Guardar estos datos en el pedido"}
              </button>
            )}
          </div>

          {modosDisponibles.length > 1 && (
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              {modosDisponibles.map(([k, label]) => (
                <button key={k} type="button" onClick={() => setModo(k)}
                  style={{
                    flex: 1, padding: "9px 4px", fontSize: 13.5, fontWeight: 700, cursor: "pointer",
                    border: `1.5px solid ${modo === k ? "var(--ok)" : "var(--borde-fuerte)"}`, borderRadius: 10,
                    background: modo === k ? "var(--ok)" : "var(--superficie)", color: modo === k ? "#fff" : "var(--texto-2)",
                  }}>
                  {label}
                </button>
              ))}
            </div>
          )}

          {sinCandidatos && modo === "anticipo" && (
            <Aviso tono="alerta">
              Este pedido no tiene prendas cargadas (solo el precio final): se factura por el
              monto de abajo. Para que la próxima vez salgan solas, cargue las prendas en el pedido.
            </Aviso>
          )}

          {hayDescuadre && (
            aceptaSuma ? (
              <Aviso tono="ok">
                La factura saldrá por la suma de las prendas: <b>{fmt$(d.sumaLineas)}</b> (el pedido dice {fmt$(d.total)}).{" "}
                <button type="button" onClick={() => setAceptaSuma(false)}
                  style={{ border: "none", background: "none", padding: 0, minHeight: 0, color: "inherit", fontWeight: 800, textDecoration: "underline", cursor: "pointer", fontSize: "inherit" }}>
                  Cambiar
                </button>
              </Aviso>
            ) : (
              <Aviso tono="peligro">
                <b>El precio del pedido y la suma de las prendas no son iguales.</b>
                <div style={{ margin: "4px 0 10px" }}>
                  Precio del pedido: <b>{fmt$(d.total)}</b> · Las prendas suman: <b>{fmt$(d.sumaLineas)}</b>.
                  Elija por cuánto sale la factura:
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <button type="button" className="ti-btn chico" onClick={facturarPrecioDelPedido} style={{ whiteSpace: "normal", height: "auto", padding: "9px 12px", lineHeight: 1.25 }}>
                    Facturar {fmt$(d.total)} — el precio del pedido, en una sola línea
                  </button>
                  <button type="button" className="ti-btn chico" onClick={() => setAceptaSuma(true)} style={{ whiteSpace: "normal", height: "auto", padding: "9px 12px", lineHeight: 1.25 }}>
                    Facturar {fmt$(d.sumaLineas)} — la suma de las prendas, una línea por prenda
                  </button>
                </div>
              </Aviso>
            )
          )}

          {modo === "elegir" && (
            <div style={{ marginBottom: 8, border: "1px solid #eee", borderRadius: 8, padding: 8 }}>
              {[
                ["factura", "Del carrito"],
                ["aparte", "Pago aparte (normalmente NO van en esta factura)"],
                ["sinPrecio", "Sin precio — escriba uno para incluirlas"],
              ].map(([origen, titulo]) => {
                const items = candidatos.filter(c => c.origen === origen);
                if (!items.length) return null;
                return (
                  <div key={origen} style={{ marginBottom: 4 }}>
                    <div style={{
                      fontSize: 13, color: "#6F6A78", fontWeight: 700,
                      textTransform: "uppercase", margin: "4px 0 2px",
                    }}>
                      {titulo}
                    </div>
                    {items.map(c => {
                      const est = estadoDe(c);
                      const faltaPrecio = est.incluido && !(est.precio > 0);
                      return (
                        <div key={c.key} style={{
                          display: "flex", alignItems: "center", gap: 6, padding: "4px 0",
                          borderBottom: "1px solid #f5f5f5", fontSize: 14,
                        }}>
                          <input type="checkbox" checked={est.incluido}
                            onChange={e => setOverride(c.key, "incluido", e.target.checked)} />
                          <span style={{ flex: 1 }}>{c.tipo}</span>
                          <input type="number" min={0} step="0.01" value={est.precio ?? ""}
                            onChange={e => setOverride(c.key, "precio",
                              e.target.value === "" ? null : parseFloat(e.target.value))}
                            placeholder="precio"
                            style={{
                              width: 78, padding: "8px 6px", fontSize: 14, textAlign: "right",
                              border: `1px solid ${faltaPrecio ? "#c0392b" : "#ddd"}`, borderRadius: 5,
                            }} />
                          <span style={{ color: "#888", fontSize: 13 }}>×</span>
                          <input type="number" min={0} max={c.qtyBase} value={est.qty}
                            onChange={e => {
                              const v = Math.max(0, Math.min(c.qtyBase, parseInt(e.target.value, 10) || 0));
                              setOverride(c.key, "qty", v);
                            }}
                            style={{
                              width: 54, padding: "8px 6px", fontSize: 14, textAlign: "center",
                              border: "1px solid #ddd", borderRadius: 5,
                            }} />
                          <span style={{ color: "#888", fontSize: 13 }}>de {c.qtyBase}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {lineasManuales.map(l => (
                <div key={l.id} style={{
                  display: "flex", alignItems: "center", gap: 6, padding: "4px 0",
                  borderBottom: "1px solid #f5f5f5", fontSize: 14,
                }}>
                  <input value={l.desc} onChange={e => cambiarLineaManual(l.id, "desc", e.target.value)}
                    placeholder="Descripción del cobro"
                    style={{
                      flex: 1, minWidth: 0, padding: "8px 8px", fontSize: 14,
                      border: "1px solid #ddd", borderRadius: 5,
                    }} />
                  <input type="number" min={0} step="0.01" value={l.precio}
                    onChange={e => cambiarLineaManual(l.id, "precio", e.target.value)}
                    placeholder="precio"
                    style={{
                      width: 78, padding: "8px 6px", fontSize: 14, textAlign: "right",
                      border: "1px solid #ddd", borderRadius: 5,
                    }} />
                  <span style={{ color: "#888", fontSize: 13 }}>×</span>
                  <input type="number" min={1} value={l.qty}
                    onChange={e => cambiarLineaManual(l.id, "qty", Math.max(1, parseInt(e.target.value, 10) || 1))}
                    style={{
                      width: 54, padding: "8px 6px", fontSize: 14, textAlign: "center",
                      border: "1px solid #ddd", borderRadius: 5,
                    }} />
                  <button onClick={() => quitarLineaManual(l.id)} title="Quitar línea"
                    style={{
                      border: "none", background: "transparent", color: "#c0392b",
                      cursor: "pointer", fontSize: 14, padding: "0 3px",
                    }}>
                    ✕
                  </button>
                </div>
              ))}

              <button onClick={agregarLineaManual}
                style={{
                  marginTop: 6, width: "100%", padding: "5px 8px", borderRadius: 6,
                  border: "1px dashed #bbb", background: "#fff", color: "#666",
                  fontSize: 13, fontWeight: 700, cursor: "pointer",
                }}>
                + Agregar línea (un cobro que no está en el carrito)
              </button>

              <div style={{ textAlign: "right", fontWeight: 800, fontSize: 14, marginTop: 6 }}>
                Total seleccionado: {fmt$((lineasElegidas || []).reduce((s, l) => s + l.precio * l.qty, 0))}
              </div>
            </div>
          )}

          {modo === "anticipo" && (
            <div style={{ marginBottom: 8, display: "grid", gap: 6 }}>
              <label style={etiqueta}>
                {sinCandidatos ? "Monto a facturar" : "Monto del anticipo"}
                <input type="number" min={0} step="0.01" value={montoAnticipo}
                  onChange={e => setMontoAnticipo(e.target.value)}
                  placeholder="0.00" style={{ ...inp, marginTop: 2 }} />
              </label>
              <label style={etiqueta}>
                Descripción (si la deja vacía se arma sola)
                <input value={notaAnticipo} onChange={e => setNotaAnticipo(e.target.value)}
                  placeholder={
                    (d.total - (montoNum(montoAnticipo) || 0)) <= 0.01
                      ? (pedido.tipoPrenda || pedido.cliente || `Pedido #${pedido.id}`)
                      : `Anticipo. Total pedido ${fmt$(d.total)} · Saldo pendiente ${fmt$(d.total - (montoNum(montoAnticipo) || 0))}`
                  }
                  style={{ ...inp, marginTop: 2 }} />
              </label>
            </div>
          )}

          {!emitiendo && noSePuedeEmitir && (
            <div style={{ fontSize: 13.5, color: "var(--texto-2)", marginBottom: 6, fontWeight: 600 }}>
              {!emisor ? "Falta elegir quién factura (arriba, en «Emite»)."
                : faltaElegirMonto ? "Falta elegir por cuánto sale la factura (aviso rojo de arriba)."
                : modo === "elegir" ? "Marque al menos una prenda con precio."
                : "Escriba el monto a facturar."}
            </div>
          )}
          <button
            type="button"
            className={"ti-btn bloque " + (ambiente === "01" ? "rojo" : "verde")}
            onClick={emitir}
            disabled={emitiendo || noSePuedeEmitir}
            style={{ whiteSpace: "normal", height: "auto", minHeight: 50, padding: "10px 14px", lineHeight: 1.25 }}
          >
            {emitiendo
              ? "Emitiendo…"
              : ambiente === "01"
                ? (facturasVigentes(facturas).length ? "🧾 Emitir OTRA factura REAL ante Hacienda" : "🧾 Emitir factura REAL ante Hacienda")
                : "🧪 Emitir factura de PRUEBA"}
          </button>
        </>
      )}
    </div>
  );
}

function Abonos({ abonos, personas }) {
  if (!abonos || abonos.length === 0) return null;
  // Cuando cada abono ya está atribuido a un beneficiario, la tabla de
  // Beneficiarios lo muestra en su fila: repetir la lista completa acá sería
  // la misma gente dos veces seguidas. En ese caso se colapsa a un resumen.
  const nombres = new Set((personas || []).map(p => normNombre(p.nombre)).filter(Boolean));
  const total = abonos.reduce((s, a) => s + parseFloat(a.monto || 0), 0);
  const redundante = nombres.size > 0 && abonos.every(a => nombres.has(normNombre(a.nota)));

  const lista = abonos.map((a, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            gap: 8,
            padding: "5px 0",
            borderBottom: "1px solid #f5f5f5",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 800, color: "#155724" }}>
            ${parseFloat(a.monto).toFixed(2)}
          </span>
          {a.metodo && (
            <span
              style={{
                fontSize: 12,
                background: "#d4edda",
                color: "#155724",
                padding: "1px 7px",
                borderRadius: 10,
                fontWeight: 700,
              }}
            >
              {a.metodo}
            </span>
          )}
          <span style={{ fontSize: 12.5, color: "#666", flex: 1 }}>{a.nota}</span>
          <span style={{ fontSize: 12, color: "#77727F" }}>{a.fecha}</span>
        </div>
      ));

  const titulo = {
    fontSize: 12,
    color: "#27AE60",
    fontWeight: 700,
    textTransform: "uppercase",
    marginBottom: 6,
  };

  if (redundante) {
    return (
      <details style={{ marginTop: 12 }}>
        <summary style={{ ...titulo, cursor: "pointer", userSelect: "none", marginBottom: 0 }}>
          💵 {abonos.length} abonos · {fmt$(total)}
          <span style={{ color: "#827D8A", fontWeight: 600, textTransform: "none", marginLeft: 6 }}>
            — desglosados en cada beneficiario
          </span>
        </summary>
        <div style={{ marginTop: 6 }}>{lista}</div>
      </details>
    );
  }

  return (
    <div style={{ marginTop: 12 }}>
      <div style={titulo}>💵 Abonos registrados</div>
      {lista}
    </div>
  );
}

function Imagenes({ pedido, onVerFoto }) {
  const imagenes = (pedido.imagenes || []).filter(i => imgSrc(i));
  if (imagenes.length === 0) return null;
  const urls = imagenes.map(imgSrc);
  return (
    <div style={{ marginTop: 12 }}>
      <div
        style={{
          fontSize: 12,
          color: "#28A745",
          fontWeight: 700,
          textTransform: "uppercase",
          marginBottom: 8,
        }}
      >
        ☁️ Imágenes
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {imagenes.map((img, i) => (
          <div key={i} style={{ position: "relative" }}>
            <img
              src={imgSrc(img)}
              alt={img.nombre}
              style={{
                width: 80,
                height: 80,
                borderRadius: 8,
                objectFit: "contain",
                background: "#f5f5f5",
                border: "1.5px solid " + (img.driveUrl ? "#a8d8a8" : "#e0e0e0"),
                cursor: "zoom-in",
              }}
              onClick={() => onVerFoto(urls, i)}
            />
            {img.driveUrl && (
              <div
                style={{
                  position: "absolute",
                  bottom: 3,
                  right: 3,
                  background: "rgba(40,167,69,0.9)",
                  borderRadius: 4,
                  padding: "1px 4px",
                  fontSize: 11,
                  color: "#fff",
                  fontWeight: 700,
                }}
              >
                ☁️
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Uniformes completos: qué cuesta vestir a una persona de cada puesto. Los
// precios salen de las prendas del pedido, así que esto solo agrupa — no suma
// nada al total.
export function UniformesCompletos({ pedido }) {
  const kits = conjuntosResueltos(pedido);
  if (!kits.length) return null;
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: "#565656", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 }}>
        🧑‍🍳 Uniformes completos
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {kits.map((k, i) => (
          <div key={i} style={{ background: "#fff", border: "1.5px solid #eee", borderRadius: 10, padding: "9px 12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#2C1654" }}>{k.nombre || "Uniforme"}</span>
              <span style={{ fontSize: 15, fontWeight: 900, color: "#6E2B39", fontVariantNumeric: "tabular-nums" }}>{fmt$(k.total)}</span>
            </div>
            <div style={{ fontSize: 12.5, color: "#888", marginTop: 3 }}>
              {k.piezas.map(pz => (pz.qty > 1 ? `${pz.qty}× ` : "") + pz.nombre).join(" + ")}
            </div>
            {k.faltantes.length > 0 && (
              <div style={{ fontSize: 12.5, color: "#B3392F", marginTop: 3 }}>
                Sin precio en el pedido: {k.faltantes.join(", ")}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ComponentesKit({ componentes, catalogo }) {
  const comps = (Array.isArray(componentes) ? componentes : []).filter(c => c && (c.nombre || c.cantidad));
  if (comps.length === 0) return null;
  const buscar = ref => (Array.isArray(catalogo) ? catalogo : []).find(p => String(p.id) === String(ref));
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: "#565656", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 }}>
        ➕ Otras prendas del pedido
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {comps.map((c, i) => {
          const tq = c.tallasQty && typeof c.tallasQty === "object" ? c.tallasQty : null;
          const tallas = tq ? Object.entries(tq).filter(([, v]) => parseInt(v, 10) > 0) : [];
          const total = tallas.length
            ? tallas.reduce((a, [, v]) => a + (parseInt(v, 10) || 0), 0)
            : c.cantidad;
          const prod = buscar(c.catalogoRef);
          const img = prod && (prod.imagenes || []).find(x => imgSrc(x));
          const bordados = prod
            ? (prod.tecnicas || []).flatMap(t => (t.disenos || []).map(d => ({ ...d, tecnica: t.tipo })))
            : [];
          return (
            <div key={i} style={{ background: "#fff", border: "1.5px solid #eee", borderRadius: 10, padding: "9px 12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {total != null && total !== "" && (
                  <span style={{ minWidth: 34, textAlign: "center", fontWeight: 800, fontSize: 15, color: "#333", fontVariantNumeric: "tabular-nums" }}>{total}</span>
                )}
                {img && (
                  // `contain`, no `cover`: varias fichas del catálogo son
                  // láminas con la prenda al borde, y recortando al centro la
                  // miniatura salía en blanco. Si la imagen no carga, se oculta.
                  <img src={imgSrc(img)} alt="" loading="lazy"
                       onError={e => { e.currentTarget.style.display = "none"; }}
                       style={{ width: 34, height: 34, objectFit: "contain", background: "#fafafa", borderRadius: 7, border: "1px solid #eee", flexShrink: 0 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#2C1654" }}>
                    {c.nombre || (prod ? prod.nombre : "Prenda")}
                    {!tallas.length && c.talla && (
                      <span style={{ marginLeft: 6, fontSize: 12.5, color: "#777", fontWeight: 600 }}>
                        · {/[úu]nica/i.test(String(c.talla)) ? "talla única" : "talla " + c.talla}
                      </span>
                    )}
                  </div>
                  {c.nota && <div style={{ fontSize: 12.5, color: "#888", marginTop: 2 }}>{c.nota}</div>}
                  {prod && (
                    <div style={{ fontSize: 12, color: "#9B59B6", marginTop: 2 }}>
                      {prod.icono || "📖"} ficha de «{prod.nombre}»
                      {bordados.length ? ` · ${bordados.length} bordado${bordados.length !== 1 ? "s" : ""}` : ""}
                    </div>
                  )}
                </div>
              </div>

              {tallas.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 8, paddingTop: 8, borderTop: "1px solid #f4f4f4" }}>
                  {tallas.map(([t, v]) => (
                    <span key={t} style={{ fontSize: 12.5, fontWeight: 700, background: "#f4f0fa", color: "#2C1654", borderRadius: 6, padding: "3px 8px", fontVariantNumeric: "tabular-nums" }}>
                      {t} <span style={{ color: "#9B59B6" }}>{v}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Cada fila es un acordeón: se toca y despliega el detalle de esa persona
// (prendas con talla y spec, medidas tomadas, abono). Antes las medidas
// vivían en una tabla aparte debajo, así que la misma gente salía listada
// dos veces; ahora el detalle cuelga de su propia fila.
export function Personas({ personas, abonos, esAdmin }) {
  const [abiertos, setAbiertos] = useState(() => new Set());
  const [busca, setBusca] = useState("");
  // ⚠ Los filtros son una LISTA, no un objeto por campo: se agregan de a uno
  // con el +, y vacia significa "solo el primero, sin valor elegido".
  const [lineas, setLineas] = useState([]);
  const [orden, setOrden] = useState("");
  // ⚠ Arranca CERRADA solo cuando la lista es larga: con 5 nombres cerrarla
  // agrega un toque y no ahorra nada.
  const [abierta, setAbierta] = useState(() => (personas || []).length <= 12);
  const abonoPorNombre = useMemo(() => {
    const m = new Map();
    for (const a of abonos || []) {
      const k = normNombre(a.nota);
      if (!k) continue;
      m.set(k, (m.get(k) || 0) + parseFloat(a.monto || 0));
    }
    return m;
  }, [abonos]);
  if (!personas || personas.length === 0) return null;
  // Normaliza: si la persona no tiene prendas[], crea una virtual desde
  // su talla/precio sueltos (compat con shape viejo).
  const gente = personas.map(p => {
    if (Array.isArray(p.prendas) && p.prendas.length > 0) return p;
    return {
      ...p,
      prendas: p.talla || p.precio != null
        ? [{ id: 0, tipo: "", talla: p.talla || "", precio: p.precio }]
        : [],
    };
  });
  const toggle = key => setAbiertos(prev => {
    const n = new Set(prev);
    n.has(key) ? n.delete(key) : n.add(key);
    return n;
  });
  const abonoDe = p => {
    const reg = abonoPorNombre.get(normNombre(p.nombre));
    if (reg != null) return reg;
    const m = p.medidas && p.medidas.abono;
    return m != null && m !== "" ? parseFloat(m) : null;
  };
  const cols = 6 + (esAdmin ? 1 : 0);

  // Los filtros NO estan escritos a mano: salen de lo que este pedido traiga
  // cargado. El grado y la seccion viven dentro de `cargo` ("1° BACH B"), y hay
  // pedidos con `color` o `expediente` que la tabla ni muestra.
  const facetas = facetasDe(gente);
  const filtros = Object.fromEntries(lineas.filter(l => l.valor).map(l => [l.clave, l.valor]));
  const visibles = filtrarPersonas(gente, busca, filtros);
  // el numero de fila sale del indice de CARGA, no de la lista filtrada
  const ordenadas = ordenarPersonas(visibles, orden, indicesDe(gente));
  const filtrando = !!busca || Object.values(filtros).some(Boolean);
  const porTalla = resumenPorTalla(gente);

  const th = { padding: "5px 8px", fontSize: 12, fontWeight: 700, color: "#1A5276", textTransform: "uppercase" };
  const ctrl = { fontSize: 13, padding: "5px 8px", border: "1px solid #cfe0ee", borderRadius: 7, background: "#fff", color: "#2C1654" };

  return (
    <div style={{ marginTop: 12 }}>
      <div
        onClick={() => setAbierta(v => !v)}
        style={{
          fontSize: 12, color: "#1A5276", fontWeight: 700, textTransform: "uppercase",
          marginBottom: 6, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
        }}
      >
        <span>{abierta ? "▼" : "▶"} 👥 {gente.length} beneficiario{gente.length !== 1 ? "s" : ""}</span>
        {/* Cerrada, el reparto por talla dice lo que uno va a buscar la mayoria
            de las veces sin tener que abrir las 57 filas. */}
        {!abierta && porTalla.map(t => (
          <span key={t.talla} style={{ color: "#7fa3bd", fontWeight: 600, textTransform: "none" }}>
            {t.talla}·{t.n}
          </span>
        ))}
      </div>

      {/* El buscador queda SIEMPRE visible: escribir un nombre abre la lista ya
          filtrada, sin tener que desplegarla primero. */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <input
          value={busca}
          onChange={e => { setBusca(e.target.value); if (e.target.value) setAbierta(true); }}
          placeholder="🔍 Buscar en todo…"
          style={{ ...ctrl, flex: "1 1 150px", minWidth: 120 }}
        />
        {filtrando && (
          <>
            <span style={{ fontSize: 12.5, color: "#1A5276", fontWeight: 700 }}>
              {visibles.length} de {gente.length}
            </span>
            <button
              onClick={() => { setBusca(""); setLineas([]); }}
              style={{ ...ctrl, cursor: "pointer", color: "#C0392B", fontWeight: 700 }}
            >
              Limpiar
            </button>
          </>
        )}
      </div>

      {/* ⚠ Un desplegable por cada campo llenaba DOS filas de la pantalla del
          celular aunque no se usara ninguno. Javier: «debería salir solo una
          disponible con opción de cambiar, y ahí un signo más para agregar las
          opciones de filtro solo si se necesitan». Va una linea a la vez: se
          elige el campo, se elige el valor, y el + suma otra. */}
      {facetas.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 8 }}>
          {(lineas.length ? lineas : [{ clave: facetas[0].clave, valor: "" }]).map((ln, i) => {
            const f = facetas.find(x => x.clave === ln.clave) || facetas[0];
            // los campos ya usados en otra linea no se vuelven a ofrecer
            const libres = facetas.filter(x => x.clave === f.clave
              || !lineas.some((o, j) => j !== i && o.clave === x.clave));
            const set = cambios => setLineas(prev => {
              const base = prev.length ? [...prev] : [{ clave: facetas[0].clave, valor: "" }];
              base[i] = { ...base[i], ...cambios };
              return base;
            });
            return (
              <div key={i} style={{ display: "flex", gap: 5, alignItems: "center" }}>
                <select
                  value={f.clave}
                  onChange={e => set({ clave: e.target.value, valor: "" })}
                  style={{ ...ctrl, flex: "0 1 auto", color: "#1A5276", fontWeight: 700 }}
                >
                  {libres.map(x => <option key={x.clave} value={x.clave}>{x.etiqueta}</option>)}
                </select>
                <select
                  value={ln.valor || ""}
                  onChange={e => { set({ valor: e.target.value }); if (e.target.value) setAbierta(true); }}
                  style={{ ...ctrl, flex: "1 1 90px", minWidth: 0,
                           background: ln.valor ? "#EBF5FB" : "#fff" }}
                >
                  <option value="">Todos</option>
                  {f.valores.map(v => (
                    <option key={v.v} value={v.v}>
                      {(v.v.length > 30 ? v.v.slice(0, 29) + "…" : v.v)} ({v.n})
                    </option>
                  ))}
                </select>
                {i > 0 ? (
                  <button
                    title="Quitar este filtro"
                    onClick={() => setLineas(prev => prev.filter((_, j) => j !== i))}
                    style={{ ...ctrl, cursor: "pointer", color: "#C0392B", fontWeight: 800, padding: "5px 9px" }}
                  >×</button>
                ) : <span style={{ width: 0 }} />}
                {/* el + solo en la ultima linea, y solo si queda algun campo sin usar */}
                {i === (lineas.length ? lineas.length : 1) - 1
                  && lineas.length < facetas.length && (
                  <button
                    title="Agregar otro filtro"
                    onClick={() => setLineas(prev => {
                      const base = prev.length ? prev : [{ clave: facetas[0].clave, valor: "" }];
                      const usadas = base.map(x => x.clave);
                      const nueva = facetas.find(x => !usadas.includes(x.clave));
                      return nueva ? [...base, { clave: nueva.clave, valor: "" }] : base;
                    })}
                    style={{ ...ctrl, cursor: "pointer", color: "#1A5276", fontWeight: 800, padding: "5px 10px" }}
                  >+</button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {abierta && visibles.length === 0 && (
        <div style={{ fontSize: 13, color: "#6F6A78", fontStyle: "italic", padding: "10px 4px" }}>
          Ninguna persona coincide. Pruebe con menos filtros.
        </div>
      )}

      <div style={{ overflowX: "auto", display: abierta && visibles.length ? "block" : "none" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 13,
          }}
        >
          <thead>
            <tr style={{ background: "#EBF5FB" }}>
              {/* El orden se pide tocando la columna. Antes era un desplegable
                  mas en la barra: ocupaba espacio en el celular para algo que
                  el encabezado ya puede hacer gratis. */}
              {[["#", ""], ["Nombre", "nombre"], ["Cargo", "cargo"],
                ["Talla taller", "gafete"], ["Prendas", ""],
                ...(esAdmin ? [["Abonado", ""]] : []), ["", ""]].map(([h, clave], hi) => (
                <th
                  key={hi}
                  onClick={() => (clave || h === "#") && setOrden(o => (o === clave ? "" : clave))}
                  title={clave || h === "#" ? "Ordenar por " + (h || "carga") : undefined}
                  style={{
                    padding: "5px 8px",
                    textAlign: h === "Abonado" ? "right" : "left",
                    fontSize: 12,
                    fontWeight: 700,
                    color: orden === clave && clave ? "#0d3b5c" : "#1A5276",
                    textTransform: "uppercase",
                    cursor: clave || h === "#" ? "pointer" : "default",
                    whiteSpace: "nowrap",
                  }}
                >
                  {h}{clave && orden === clave ? " ▲" : ""}
                  {h === "#" && !orden ? " ▲" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* ⚠ Se recorre lo ORDENADO/FILTRADO, pero el numero de fila que
                se pinta es `orig`, el de carga: las hojas ya impresas y los
                abonos anotados se refieren a ese numero. Si se renumerara al
                ordenar, dejarian de coincidir. */}
            {ordenadas.map(({ p, orden: orig }) => {
              const i = orig;
              const key = p.id || orig;
              const open = abiertos.has(key);
              const abono = abonoDe(p);
              return (
              <Fragment key={key}>
              <tr
                onClick={() => toggle(key)}
                style={{
                  borderBottom: "1px solid #f0f8ff",
                  background: open ? "#EBF5FB" : i % 2 === 0 ? "#fff" : "#f8fcff",
                  cursor: "pointer",
                }}
              >
                <td style={{ padding: "5px 8px", color: "#77727F", verticalAlign: "top" }}>{i + 1}</td>
                <td style={{ padding: "5px 8px", fontWeight: 700, color: "#2C1654", verticalAlign: "top" }}>
                  {p.nombre || "—"}
                </td>
                <td style={{ padding: "5px 8px", color: "#555", verticalAlign: "top" }}>{p.cargo || "—"}</td>
                <td style={{ padding: "5px 8px", textAlign: "center", color: "#555", verticalAlign: "top" }}>
                  {p.gafete || "—"}
                </td>
                <td style={{ padding: "5px 8px" }}>
                  {p.prendas.length === 0
                    ? <span style={{ color: "#827D8A" }}>—</span>
                    : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        {agruparPrendas(p.prendas).map((g, j) => {
                          const subtotal =
                            g.precio != null && g.precio !== ""
                              ? parseFloat(g.precio) * g.qty
                              : null;
                          return (
                            <span key={j} style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                              {g.qty > 1 && (
                                <span style={{ fontWeight: 800, color: "#E67E22", fontSize: 12.5 }}>
                                  {g.qty}×
                                </span>
                              )}
                              {g.tipo && <span style={{ color: "#555", fontSize: 12.5 }}>{g.tipo}</span>}
                              {g.talla && (
                                <span
                                  style={{
                                    background: "#1A5276",
                                    color: "#fff",
                                    borderRadius: 10,
                                    padding: "1px 7px",
                                    fontWeight: 700,
                                    fontSize: 12,
                                  }}
                                >
                                  {g.talla}
                                </span>
                              )}
                              {subtotal != null && (
                                <span style={{ fontSize: 12, color: "#27AE60", fontWeight: 700 }}>
                                  ${subtotal.toFixed(2)}
                                </span>
                              )}
                              {g.spec && (
                                <span style={{ fontSize: 11, color: "#888", fontStyle: "italic" }}>
                                  {g.spec}
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )
                  }
                </td>
                {esAdmin && (
                  <td style={{ padding: "5px 8px", textAlign: "right", verticalAlign: "top", fontWeight: 800, color: abono ? "#155724" : "#ccc", fontVariantNumeric: "tabular-nums" }}>
                    {abono != null ? fmt$(abono) : "—"}
                  </td>
                )}
                <td style={{ padding: "5px 8px", textAlign: "right", verticalAlign: "top", color: "#1A5276", fontSize: 12 }}>
                  {open ? "▲" : "▼"}
                </td>
              </tr>
              {open && (
                <tr style={{ background: "#f8fbff" }}>
                  <td colSpan={cols} style={{ padding: "2px 8px 10px 30px", borderBottom: "1px solid #e4ecf4" }}>
                    <DetallePersona persona={p} abono={abono} />
                  </td>
                </tr>
              )}
              </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Contenido desplegado de una fila de beneficiario: sus prendas con talla y
// especificación, las medidas tomadas y lo que abonó.
function DetallePersona({ persona, abono }) {
  const prendas = agruparPrendas(persona.prendas || []);
  const meds = persona.medidas || {};
  const hayMeds = meds.pantalon || meds.chaqueta || meds.quepi;
  const nada = prendas.length === 0 && !hayMeds && abono == null;
  if (nada) {
    return <span style={{ fontSize: 12.5, color: "#827D8A", fontStyle: "italic" }}>Sin detalle capturado para esta persona.</span>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {prendas.length > 0 && (
        <div>
          <div style={SUBTIT}>Prendas</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {prendas.map((g, j) => (
              <div key={j} style={{ fontSize: 12.5, color: "#444", display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 800, color: "#E67E22" }}>{g.qty}×</span>
                <span>{g.tipo || "Prenda"}</span>
                <span style={{ background: g.talla ? "#1A5276" : "#ddd", color: g.talla ? "#fff" : "#888", borderRadius: 10, padding: "1px 7px", fontWeight: 700, fontSize: 12 }}>
                  {g.talla || "sin talla"}
                </span>
                {g.precio != null && g.precio !== "" && (
                  <span style={{ color: "#27AE60", fontWeight: 700 }}>{fmt$(g.precio)} c/u</span>
                )}
                {g.spec && <span style={{ color: "#888", fontStyle: "italic" }}>{g.spec}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
      {hayMeds && (
        <div>
          <div style={SUBTIT}>📐 Medidas</div>
          {seccionMedidas("Pantalón", "#7D6608", PANT_LABELS, meds.pantalon)}
          {seccionMedidas("Chaqueta", "#6C3483", CHAQ_LABELS, meds.chaqueta)}
          {meds.quepi?.contornoCabeza != null && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#1A5276", textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 3 }}>Quepi</div>
              {chipMedida("Contorno", `${meds.quepi.contornoCabeza} cm`)}
            </div>
          )}
        </div>
      )}
      {abono != null && (
        <div style={{ fontSize: 12.5, color: "#2e7d32", fontWeight: 700 }}>
          💵 Abonó {fmt$(abono)}
        </div>
      )}
    </div>
  );
}

const SUBTIT = { fontSize: 11, fontWeight: 800, color: "#888", textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 3 };

const chipMedida = (label, val) => (
  <span key={label} style={{ display: "inline-flex", gap: 2, alignItems: "baseline", background: "#f0f4f8", borderRadius: 4, padding: "1px 5px", marginRight: 3, marginBottom: 3 }}>
    <span style={{ fontSize: 11, color: "#6F6A78", fontWeight: 700 }}>{label}</span>
    <span style={{ fontSize: 12.5, fontWeight: 800, color: "#1A5276" }}>{val}</span>
  </span>
);

function seccionMedidas(titulo, color, labels, obj) {
  if (!obj) return null;
  const vals = labels.filter(([k]) => obj[k] != null && obj[k] !== "");
  if (!vals.length) return null;
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 3 }}>{titulo}</div>
      <div style={{ display: "flex", flexWrap: "wrap" }}>
        {vals.map(([k, l]) => chipMedida(l, `${obj[k]} cm`))}
      </div>
    </div>
  );
}

const PANT_LABELS = [["cintura","Cintura"],["base","Base"],["muslo","Muslo"],["largo","Largo"],["rodilla","Rodilla"],["ruedo","Ruedo"],["tiroD","Tiro D."],["tiroT","Tiro T."]];
const CHAQ_LABELS = [["hombro","Hombro"],["pecho","Pecho"],["cintura","Cintura"],["cadera","Cadera"],["largo","Largo"],["sisa","Sisa"],["manga","Manga"],["puno","Puño"],["cuello","Cuello"],["escote","Escote"],["costado","Costado"],["alto","Alto"],["talle","Talle"],["sep","Sep."],["ctcodo","Ct.Codo"],["altcodo","Alt.Codo"]];

// Cadena de un pedido: de dónde viene (origenRef) y qué salió de él. Deja
// ver de un vistazo que la cotización con las medidas y el pedido con los
// abonos son el mismo trabajo, aunque vivan en filas distintas.
function CadenaPedido({ pedido, pedidos, onVerPedido }) {
  const lista = pedidos || [];
  const origen = pedido.origenRef
    ? lista.find(p => String(p.id) === String(pedido.origenRef))
    : null;
  const derivados = lista.filter(p => String(p.origenRef || "") === String(pedido.id));
  if (!origen && derivados.length === 0) return null;

  const etiqueta = p => (p.esCotizacion ? "COT-" : "N°") + String(p.id).padStart(4, "0");
  const resumen = p => {
    const personas = (p.personas || []).length;
    const partes = [];
    if (personas) partes.push(`${personas} persona${personas === 1 ? "" : "s"}`);
    const conMeds = (p.personas || []).filter(
      x => x.medidas && (x.medidas.pantalon || x.medidas.chaqueta || x.medidas.quepi)
    ).length;
    if (conMeds) partes.push(`${conMeds} con medidas`);
    const ab = (p.abonos || []).reduce((s, a) => s + parseFloat(a.monto || 0), 0);
    if (ab > 0) partes.push(`${fmt$(ab)} abonado`);
    return partes.join(" · ");
  };

  const tarjeta = (p, titulo) => (
    <div
      key={p.id}
      style={{
        background: "#F5F0FA",
        border: "1.5px solid #9B59B6",
        borderRadius: 10,
        padding: "10px 14px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 10,
        marginBottom: 8,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: "#6C3483" }}>
          {titulo} — {etiqueta(p)}
        </div>
        <div style={{ fontSize: 12.5, color: "#555", marginTop: 2 }}>
          {p.cliente}
          {resumen(p) ? " · " + resumen(p) : ""}
        </div>
      </div>
      {onVerPedido && (
        <button
          onClick={() => onVerPedido(p)}
          style={{
            padding: "6px 12px",
            borderRadius: 7,
            border: "none",
            background: "#9B59B6",
            color: "#fff",
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 12.5,
            flexShrink: 0,
          }}
        >
          Ver →
        </button>
      )}
    </div>
  );

  return (
    <div style={{ marginBottom: 8 }}>
      {origen && tarjeta(origen, "📋 Viene de")}
      {derivados.map(p => tarjeta(p, "➡️ Derivó en"))}
    </div>
  );
}

function VinculadoCard({ icono, label, color, vinc, prefijo, onVer, onCrear }) {
  if (vinc) {
    return (
      <div
        style={{
          background: color.bgClaro,
          border: "1.5px solid " + color.borde,
          borderRadius: 10,
          padding: "10px 14px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: color.borde }}>
            {icono} {label} — {prefijo}-{String(vinc.id).padStart(3, "0")}
          </div>
          <div style={{ fontSize: 12.5, color: "#555", marginTop: 2 }}>
            {vinc.estatus}
            {vinc.precioT ? " · $" + parseFloat(vinc.precioT).toFixed(2) : ""}
          </div>
        </div>
        <button
          onClick={onVer}
          style={{
            padding: "6px 12px",
            borderRadius: 7,
            border: "none",
            background: color.borde,
            color: "#fff",
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 12.5,
          }}
        >
          Ver →
        </button>
      </div>
    );
  }
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        background: "#f8f8f8",
        border: "1.5px dashed #ccc",
        borderRadius: 10,
        padding: "10px 14px",
      }}
    >
      <div style={{ fontSize: 13, color: "#888" }}>
        {icono} Lleva {label.toLowerCase()} — sin registrar aún
      </div>
      <button
        onClick={onCrear}
        style={{
          padding: "7px 14px",
          borderRadius: 8,
          border: "none",
          background: color.borde,
          color: "#fff",
          cursor: "pointer",
          fontWeight: 700,
          fontSize: 13,
        }}
      >
        + Crear {label.toLowerCase()}
      </button>
    </div>
  );
}

function ResumenPrecios({ pConf, pBord, pCuel }) {
  if (pBord <= 0 && pCuel <= 0) return null;
  return (
    <div
      style={{
        background: "#f0ebff",
        border: "1.5px solid #9B59B6",
        borderRadius: 10,
        padding: "10px 14px",
        marginTop: 4,
        marginBottom: 8,
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 800,
          color: "#9B59B6",
          textTransform: "uppercase",
          marginBottom: 6,
        }}
      >
        Resumen de precios
      </div>
      {pConf > 0 && (
        <FilaPrecio label="✂️ Confección" monto={pConf} />
      )}
      {pBord > 0 && (
        <FilaPrecio label="🪡 Bordado" monto={pBord} />
      )}
      {pCuel > 0 && (
        <FilaPrecio label="🧶 Cuello" monto={pCuel} />
      )}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 14,
          fontWeight: 900,
          color: "#2C1654",
          borderTop: "1px solid #ddd",
          paddingTop: 6,
          marginTop: 4,
        }}
      >
        <span>Total</span>
        <span>${(pConf + pBord + pCuel).toFixed(2)}</span>
      </div>
    </div>
  );
}

function FilaPrecio({ label, monto }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: 13,
        marginBottom: 3,
      }}
    >
      <span>{label}</span>
      <span style={{ fontWeight: 700 }}>${monto.toFixed(2)}</span>
    </div>
  );
}

// Información citada del catálogo cuando el pedido está vinculado (catalogoRef).
// Muestra imagen del producto, bordados con su diseño/archivo, y specs — para
// que en el detalle del pedido salga todo aunque no se haya duplicado en el
// pedido. Es informativo: siempre se cita, marcado como "del catálogo".
function DelCatalogo({ pedido, catalogo, onVerFoto }) {
  const ref = pedido.catalogoRef;
  if (!ref || !Array.isArray(catalogo)) return null;
  const prod = catalogo.find(p => String(p.id) === String(ref));
  if (!prod) return null;

  const imgs = (prod.imagenes || []).filter(i => i.supabaseUrl || i.driveUrl || imgSrc(i));
  const disenos = [];
  for (const t of prod.tecnicas || []) {
    for (const d of t.disenos || []) {
      disenos.push({ ...d, tecnica: t.tipo });
    }
  }
  const nombreArchivo = (u) => {
    if (!u) return "";
    try { return decodeURIComponent(u.split("/").pop()); } catch { return u.split("/").pop(); }
  };

  const lbl = { fontSize: 12, fontWeight: 800, color: "#8a7", textTransform: "uppercase", letterSpacing: ".04em" };
  return (
    <div style={{
      border: "1.5px solid #E4E2DB", borderRadius: 12, padding: 12,
      marginBottom: 12, background: "#FAFAF7",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: "#2C1654" }}>
          {prod.icono || "📖"} {prod.nombre}
        </span>
        <span style={{ ...lbl, color: "#b9a", border: "1px solid #e6dff0", borderRadius: 6, padding: "1px 7px" }}>
          del catálogo
        </span>
      </div>

      {imgs.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {imgs.map((img, i) => (
            <img
              key={i}
              src={img.supabaseUrl || imgSrc(img)}
              alt={prod.nombre}
              onClick={() => onVerFoto && onVerFoto(imgs.map(x => x.supabaseUrl || imgSrc(x)), i)}
              style={{
                width: imgs.length === 1 ? "100%" : 120, maxHeight: 240,
                height: imgs.length === 1 ? "auto" : 120, objectFit: "cover",
                borderRadius: 10, border: "1px solid #eee", cursor: "zoom-in",
              }}
            />
          ))}
        </div>
      )}

      {[
        ["Telas", (prod.telas || []).join(", ")],
        ["Colores", (prod.colores || []).join(", ")],
        ["Precio base", prod.precioBase ? "$" + prod.precioBase : ""],
      ].filter(([, v]) => v).map(([k, v]) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "3px 0", fontSize: 13 }}>
          <span style={{ color: "#77727F", fontWeight: 700 }}>{k}</span>
          <span style={{ color: "#333", textAlign: "right" }}>{v}</span>
        </div>
      ))}

      {disenos.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ ...lbl, color: "#9a8", marginBottom: 6 }}>Bordados · diseño y archivo</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {disenos.map((d, i) => (
              <div key={i} style={{
                display: "flex", gap: 8, alignItems: "flex-start",
                border: "1px solid #eee", borderRadius: 9, padding: 8, background: "#fff",
              }}>
                {d.disenoImg
                  ? <img
                      src={d.disenoImg}
                      alt=""
                      onClick={() => {
                        const previews = disenos.map(x => x.disenoImg).filter(Boolean);
                        const idx = previews.indexOf(d.disenoImg);
                        if (onVerFoto && idx >= 0) onVerFoto(previews, idx);
                      }}
                      style={{ width: 56, height: 40, objectFit: "contain", background: "#fff", border: "1px solid #f0f0f0", borderRadius: 5, flex: "none", cursor: onVerFoto ? "zoom-in" : "default" }}
                    />
                  : <div style={{ width: 56, height: 40, display: "grid", placeItems: "center", color: "#8C8794", fontSize: 11, border: "1px solid #f0f0f0", borderRadius: 5, flex: "none" }}>sin<br />preview</div>}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#333" }}>{d.ubicacion || "—"}</div>
                  <div style={{ fontSize: 12, color: "#6F6A78" }}>
                    {d.tecnica}{(d.ancho && d.alto) ? ` · ${d.ancho}×${d.alto} cm` : ""}
                  </div>
                  {d.disenoArchivo && (
                    <div style={{ fontSize: 12, marginTop: 3, color: "#2C1654", fontWeight: 700, wordBreak: "break-all" }}>
                      {nombreArchivo(d.disenoArchivo)}
                      {d.formato ? <span style={{ marginLeft: 5, background: "#F0ECF6", borderRadius: 4, padding: "0 5px", fontSize: 11 }}>{d.formato}</span> : null}
                    </div>
                  )}
                  {d.notas && <div style={{ fontSize: 12, color: "#777", marginTop: 3 }}>{d.notas}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Vista "🛒 Carrito": presenta el pedido como una boleta de supermercado —
// una orden = varios renglones = 1 factura, con las canastas "pago aparte" y
// "sin precio" separadas. Solo presenta; el guardado y el DTE no cambian.
function VistaCarrito({ pedido }) {
  const { factura, aparte, sinPrecio } = carritoPedido(pedido);
  const hayFactura = factura.lineas.length > 0 || parseFloat(pedido.precio || 0) > 0;

  const wrap = { border: "1px solid #eee", borderRadius: 12, overflow: "hidden", marginBottom: 12 };
  const cab = (bg, color) => ({
    background: bg, color, fontSize: 12.5, fontWeight: 800, textTransform: "uppercase",
    letterSpacing: 0.4, padding: "8px 12px", display: "flex", justifyContent: "space-between", alignItems: "center",
  });
  const fila = {
    display: "flex", alignItems: "center", gap: 10, padding: "9px 12px",
    borderTop: "1px solid #f2f2f2",
  };
  const qtyBadge = {
    minWidth: 30, textAlign: "center", fontWeight: 800, fontSize: 14, color: "#333",
    fontVariantNumeric: "tabular-nums",
  };
  const Renglon = ({ q, nombre, talla, unit, sub, mudo }) => (
    <div style={fila}>
      <span style={qtyBadge}>{q || "—"}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: "#2C1654" }}>{nombre}</span>
        {talla && (
          <span style={{ marginLeft: 6, background: "#1A5276", color: "#fff", borderRadius: 10, padding: "1px 7px", fontWeight: 700, fontSize: 12 }}>
            {/[úu]nica/i.test(String(talla)) ? "única" : talla}
          </span>
        )}
        {unit != null && !mudo && (
          <span style={{ marginLeft: 6, fontSize: 12, color: "#6F6A78" }}>× {fmt$(unit)}</span>
        )}
      </div>
      <span style={{ fontWeight: 800, fontSize: 13, color: mudo ? "#bbb" : "#1D6A3A", fontVariantNumeric: "tabular-nums" }}>
        {mudo ? "sin precio" : (sub != null ? fmt$(sub) : "—")}
      </span>
    </div>
  );

  return (
    <div>
      {/* Canasta 1 — se factura (1 DTE) */}
      {hayFactura && (
        <div style={wrap}>
          <div style={cab("#EAF7EE", "#1D6A3A")}>
            <span>🧾 Se factura · 1 DTE</span>
            <span>{fmt$(factura.total)}</span>
          </div>
          {factura.lineas.map((l, i) => (
            <Renglon key={i} q={l.qty} nombre={l.tipo} unit={l.precio}
              sub={l.subtotal} mudo={l.precio == null} />
          ))}
          <div style={{ borderTop: "1px solid #e8e8e8", padding: "8px 12px", fontSize: 13, color: "#555" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>Gravado</span><span>{fmt$(factura.gravado)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>IVA 13%</span><span>{fmt$(factura.iva)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, color: "#1D6A3A", marginTop: 2 }}>
              <span>Total (IVA incl.)</span><span>{fmt$(factura.total)}</span>
            </div>
          </div>
          {factura.descuadre && (
            <div style={{ padding: "6px 12px", fontSize: 12.5, color: "#b8860b", background: "#fffaf0" }}>
              ⚠ La suma de renglones ({fmt$(factura.sumaLineas)}) no coincide con el precio del pedido ({fmt$(factura.total)}).
            </div>
          )}
        </div>
      )}

      {/* Canasta 2 — pago aparte (no entra al DTE) */}
      {aparte.lineas.length > 0 && (
        <div style={wrap}>
          <div style={cab("#FFF4E6", "#B85C00")}>
            <span>💵 Pago aparte · no factura</span>
            <span>{fmt$(aparte.total)}</span>
          </div>
          {aparte.lineas.map((l, i) => (
            <Renglon key={i} q={l.qty} nombre={l.tipo} talla={l.talla} unit={l.precio}
              sub={l.subtotal} mudo={l.precio == null} />
          ))}
        </div>
      )}

      {/* Canasta 3 — se produce sin precio (alerta) */}
      {sinPrecio.length > 0 && (
        <div style={{ ...wrap, border: "1px dashed #d9c7a0" }}>
          <div style={cab("#FCF6E8", "#8a6d1a")}>
            <span>⚠ En producción sin precio</span>
            <span style={{ fontWeight: 700, textTransform: "none", letterSpacing: 0 }}>no se factura</span>
          </div>
          {sinPrecio.map((c, i) => (
            <Renglon key={i} q={c.qty} nombre={c.nombre} talla={c.talla} mudo />
          ))}
          <div style={{ padding: "6px 12px", fontSize: 12.5, color: "#8a6d1a", background: "#fffdf7" }}>
            Ponga el precio de estos componentes en el pedido para que entren a la factura.
          </div>
        </div>
      )}

      {!hayFactura && aparte.lineas.length === 0 && sinPrecio.length === 0 && (
        <div style={{ padding: 20, textAlign: "center", color: "#6F6A78", fontSize: 13 }}>
          Este pedido todavía no tiene renglones con precio ni componentes.
        </div>
      )}
    </div>
  );
}

export default function DetallePedidoModal({
  pedido,
  pedidos,
  asignaciones = [],
  inventario = [],
  recetas = [],
  costosBase = [],
  catalogo,
  esAdmin,
  bordados,
  cuellos,
  onVerPedido,
  onClose,
  onCambiarEstatus,
  onCambiarCosturera,
  onVerFoto,
  onIrABordados,
  onIrACuellos,
  onCrearBordadoVinc,
  onCrearCuelloVinc,
  onWhatsApp,
  onExportarPDF,
  onImprimirProduccion,
  onImprimirEntrega,
  onAbrirEdicion,
}) {
  const bVinc = bordados.find(b => String(b.confRef) === String(pedido.id));
  const cVinc = cuellos.find(cu => String(cu.confRef) === String(pedido.id));
  const pConf = parseFloat(pedido.precio || 0);
  const pBord = bVinc ? parseFloat(bVinc.precioT || 0) : 0;
  const pCuel = cVinc ? parseFloat(cVinc.precioT || 0) : 0;
  const [verVersiones, setVerVersiones] = useState(false);
  const [vista, setVista] = useState("detalle"); // "detalle" | "carrito"
  const [edRec, setEdRec] = useState(() => leerSnapshotReciente(pedido.id));
  // El carrito solo aporta si hay algo que facturar/producir: personas,
  // componentes o un precio. Sin eso, no mostramos el toggle.
  const hayCarrito = esAdmin && (
    (Array.isArray(pedido.personas) && pedido.personas.length > 0) ||
    (Array.isArray(pedido.componentes) && pedido.componentes.some(c => c && (c.nombre || c.cantidad))) ||
    parseFloat(pedido.precio || 0) > 0
  );
  const [capturaTok, setCapturaTok] = useState(pedido.capturaToken || null);
  const [generandoLink, setGenerandoLink] = useState(false);
  const [verDocs, setVerDocs] = useState(false);

  // Genera (si hace falta) y copia el link público de captura de medidas.
  const copiarLinkCaptura = async () => {
    let tok = capturaTok;
    if (!tok) {
      setGenerandoLink(true);
      const nuevoToken = generarTokenCaptura();
      tok = nuevoToken;
      try {
        // Se guarda en Supabase usando dbGuardar (convierte capturaToken a captura_token)
        const okGuardar = await dbParche(pedido.id, { capturaToken: nuevoToken });
        if (!okGuardar) throw new Error("No se pudo guardar el token en la base de datos");
        setCapturaTok(nuevoToken);
        pedido.capturaToken = nuevoToken; // que sobreviva reaperturas del modal
      } catch (e) {
        setGenerandoLink(false);
        pushToast("No pude generar el link: " + (e?.message || e), "error", 5000);
        return;
      }
      setGenerandoLink(false);
    }
    const url = urlCaptura(tok);
    try {
      await navigator.clipboard.writeText(url);
      pushToast("Link para tomar medidas copiado 📋 Mándelo por WhatsApp a quien toma las medidas.", "success", 6000);
    } catch {
      // Sin permiso para copiar solo: se muestra el link para copiarlo a mano
      // (antes salía un cuadro del navegador, en inglés y sin estilo).
      pushConfirm({
        titulo: "Link para tomar medidas",
        msg: (
          <div>
            Mantenga el dedo sobre el link para copiarlo y mándelo por WhatsApp:
            <div style={{ marginTop: 8, padding: 10, borderRadius: 10, background: "var(--fondo)", fontSize: 13.5, wordBreak: "break-all", userSelect: "all" }}>{url}</div>
          </div>
        ),
        okLabel: "Listo",
        cancelLabel: "Cerrar",
      });
    }
  };

  const deshacerEdicionReciente = async () => {
    if (!edRec || !edRec.snapshot) return;
    const ok = await pushConfirm({
      titulo: "Deshacer última edición",
      msg: `¿Volver al estado anterior del ${new Date(edRec.timestamp).toLocaleString("es-SV")}? Los cambios actuales se reemplazan.`,
      okLabel: "Sí, deshacer",
    });
    if (!ok) return;
    const snap = { ...edRec.snapshot };
    // No queremos sobreescribir el id ni deleted_at
    const idGuardado = pedido.id;
    delete snap.deleted_at;
    snap.id = idGuardado;
    try {
      // dbGuardar convierte camelCase a snake_case y maneja el upsert de forma segura
      const okGuardar = await dbGuardar(snap);
      if (okGuardar) {
        limpiarSnapshot(idGuardado);
        setEdRec(null);
        pushToast("Edición deshecha. Toque 🔄 Actualizar para ver los datos como estaban.", "success", 5000);
        onClose();
      } else {
        pushToast("No pude restaurar la edición", "error");
      }
    } catch (e) {
      pushToast("Error al deshacer: " + e.message, "error");
    }
  };

  const minsDesde = edRec ? Math.floor((Date.now() - edRec.timestamp) / 60000) : 0;

  return (
    <Modal
      title={"N.º " + String(pedido.id).padStart(4, "0") + " · " + (pedido.cliente || "(sin nombre)")}
      onClose={onClose}
    >
      {edRec && (
        <Aviso tono="alerta" icono="↩️">
          <b>Editado hace {minsDesde} min.</b> Si fue por error, puede deshacer la última edición.
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button type="button" className="ti-btn chico" onClick={deshacerEdicionReciente}>
              ↩️ Deshacer la edición
            </button>
            <button type="button" className="ti-btn chico fantasma" onClick={() => { limpiarSnapshot(pedido.id); setEdRec(null); }}>
              Quitar aviso
            </button>
          </div>
        </Aviso>
      )}
      {hayCarrito && (
        <div style={{ display: "flex", background: "#E9E4F1", borderRadius: 13, padding: 4, marginBottom: 14, gap: 4 }}>
          {[["detalle", "📋 Detalle"], ["carrito", "🛒 Carrito y factura"]].map(([v, lbl]) => (
            <button
              key={v}
              type="button"
              onClick={() => setVista(v)}
              style={{
                flex: 1, padding: "9px 10px", borderRadius: 10, border: "none", cursor: "pointer",
                fontSize: 14.5, fontWeight: 800,
                background: vista === v ? "var(--superficie)" : "transparent",
                color: vista === v ? "var(--marca)" : "var(--texto-3)",
                boxShadow: vista === v ? "0 1px 4px rgba(31,26,43,.14)" : "none",
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}

      {vista === "carrito" ? (
        <>
          <VistaCarrito pedido={pedido} />
          {/* La factura nace de la venta, no del pedido: va acá, debajo del
              carrito que ya muestra qué se cobra y cuánto. Antes vivía plegada
              en medio del detalle y no se encontraba. */}
          {esAdmin && <DetalleFactura pedido={pedido} />}
        </>
      ) : (
       <>
      <StatusYCosturera
        pedido={pedido}
        onCambiarEstatus={onCambiarEstatus}
        onCambiarCosturera={onCambiarCosturera}
      />
      <InfoTabla pedido={pedido} esAdmin={esAdmin} asignaciones={asignaciones}
                 inventario={inventario} recetas={recetas} costosBase={costosBase} />
      <EspecsDiseno disenos={pedido.disenos} onVerFoto={onVerFoto} pedido={pedido} />
      {esAdmin && !hayCarrito && <DetalleFactura pedido={pedido} />}
      <Abonos abonos={pedido.abonos} personas={pedido.personas} />
      <Imagenes pedido={pedido} onVerFoto={onVerFoto} />
      <DelCatalogo pedido={pedido} catalogo={catalogo} onVerFoto={onVerFoto} />
      <Personas personas={pedido.personas} abonos={pedido.abonos} esAdmin={esAdmin} />
      <ComponentesKit componentes={pedido.componentes} catalogo={catalogo} />
      <UniformesCompletos pedido={pedido} />

      <CadenaPedido pedido={pedido} pedidos={pedidos} onVerPedido={onVerPedido} />

      <div style={{ marginBottom: 8 }}>
        <VinculadoCard
          icono="🪡"
          label="Bordado"
          color={{ bgClaro: "#f0fff8", borde: "#1A5F5A" }}
          vinc={bVinc}
          prefijo="BORD"
          onVer={onIrABordados}
          onCrear={onCrearBordadoVinc}
        />
      </div>
      <div style={{ marginBottom: 8 }}>
        <VinculadoCard
          icono="🧶"
          label="Cuello"
          color={{ bgClaro: "#fff4e6", borde: "#B85C00" }}
          vinc={cVinc}
          prefijo="CUEL"
          onVer={onIrACuellos}
          onCrear={onCrearCuelloVinc}
        />
      </div>

      {esAdmin && <ResumenPrecios pConf={pConf} pBord={pBord} pCuel={pCuel} />}
      {esAdmin && pedido.desgloseEstimador && pedido.desgloseEstimador.modo && (
        <DesgloseEstimador desglose={pedido.desgloseEstimador} />
      )}
      {esAdmin && (
        <button type="button" className="ti-btn chico" onClick={() => setVerVersiones(true)} style={{ marginTop: 8 }}>
          🕗 Versiones anteriores
        </button>
      )}
      {verVersiones && (
        <ModalVersionesPedido pedido={pedido} onClose={() => setVerVersiones(false)} />
      )}
       </>
      )}

      {/* Acciones del pedido: siempre a la vista, pegadas abajo. Los papeles
          (hojas del taller, recibos, recordatorio) viven en "Documentos",
          agrupados por destinatario; afuera queda lo de todos los días. */}
      <div className="ti-barra" style={{ flexWrap: "wrap", gap: 6 }}>
        <button type="button" className="ti-btn chico" onClick={onWhatsApp}
          style={{ flex: "1 1 auto", padding: "0 8px", fontSize: 13.5, gap: 5, borderColor: "#9fd8b6", color: "#12733d" }}>
          💬 WhatsApp
        </button>
        {/* Para operario el panel quedaba vacío (todo es solo admin). */}
        {esAdmin && (
          <button type="button" className="ti-btn chico" onClick={() => setVerDocs(true)}
            style={{ flex: "1 1 auto", padding: "0 8px", fontSize: 13.5, gap: 5 }}>
            📄 Documentos
          </button>
        )}
        <button type="button" className="ti-btn chico primario" onClick={onAbrirEdicion}
          style={{ flex: "2 1 auto", padding: "0 8px", gap: 5 }}>
          ✏️ Editar
        </button>
      </div>

      {verDocs && (
        <PanelDocumentos
          pedido={pedido}
          esAdmin={esAdmin}
          opcionesExtra={
            onImprimirProduccion
              ? opcionesAgrupacion(pedido).filter(o => o.id !== "talla")
              : []
          }
          generandoLink={generandoLink}
          capturaTok={capturaTok}
          onClose={() => setVerDocs(false)}
          onHojaTaller={() => imprimirHojaTaller(pedido)}
          onCorteArmable={opts => imprimirCorteArmable(pedido, opts)}
          onAgrupada={id => onImprimirProduccion({ agruparPor: id })}
          onIrMarcando={onImprimirProduccion ? () => {
            // Misma hoja, sin diálogo de impresión: se llena tocando.
            // Agrupada igual que la impresa (por color si hay varios).
            const g = opcionesAgrupacion(pedido).filter(o => o.id !== "talla")[0];
            onImprimirProduccion({ agruparPor: g ? g.id : "auto", llenar: true });
          } : null}
          onExcelMedidas={() => {
            try { exportarExcelMedidas(pedido); }
            catch (e) { pushToast(e.message, "error"); }
          }}
          onPDF={onExportarPDF}
          onEntrega={onImprimirEntrega}
          onLinkMedidas={copiarLinkCaptura}
          onCalendario={() => {
            if (descargarICSPedido(pedido)) {
              pushToast("Evento .ics descargado — abre con tu calendario", "success");
            } else {
              pushToast("Sin fecha de entrega", "error");
            }
          }}
        />
      )}
    </Modal>
  );
}

const labelStyle = {
  fontSize: 12,
  fontWeight: 700,
  color: "#888",
  textTransform: "uppercase",
  marginBottom: 4,
};

// Muestra el desglose del estimador que se usó para armar el precio.
// Solo se renderiza si pedido.desgloseEstimador tiene contenido.
// Útil para revisar "¿por qué cobré X?" después de tiempo.

