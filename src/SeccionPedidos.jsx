// Pantalla "Confección": los pedidos del taller.
//
// Rediseño dic-2026 (auditoría de la app):
//  · Arriba, tres números grandes que además filtran: cuántos hay en el
//    taller, cuántos están vencidos y cuánto falta cobrar.
//  · Debajo, las pastillas por estado. Cada número es lo que la lista
//    muestra al tocarlo (antes "Todos" contaba 135 y listaba un puñado).
//  · La lista viene ordenada por lo que urge: primero lo atrasado, después lo
//    que se entrega antes. Por eso ya no hay un bloque aparte de "Próximas
//    entregas": la lista ES eso.
//  · Buscar busca en todos los pedidos, también los entregados.
//  · El botón "Nuevo pedido" queda flotando a la mano en el teléfono.
//
// Qué sale y en qué orden lo decide lib/listaPedidos.js (con pruebas).
// Toda la composición es presentacional — las acciones vienen como props.

import { dinero, hoy, resumenTallas, itemsResumen, totalPedido, saldoPedido } from "./lib/dominio.js";
import { diasPara, fechaCorta } from "./lib/fechas.js";
import { costeoPedido, colorMargen } from "./lib/costeo.js";
import { imgSrc } from "./lib/imagenes.js";
import { FILTROS_ESTADO, estaCerrado } from "./lib/listaPedidos.js";
import { TallasChips } from "./SelectorTallas.jsx";
import { WABtn } from "./lib/ui.jsx";
import { SelectorEstatus, Pastillas, Buscador, Vacio, Aviso, Etq } from "./lib/kit.jsx";
import CardPedido, { EtiquetaEntrega } from "./CardPedido.jsx";

const NOMBRE_FILTRO = { Activos: "en el taller", Vencidos: "vencidos", PorCobrar: "por cobrar", Entregados: "entregados" };

function Encabezado({ conteos, esAdmin, filtro, buscando, elegir, busqueda, setBusqueda, onNuevo }) {
  const marca = id => (!buscando && filtro === id ? " activo" : "");
  return (
    <div className="ti-cab" style={{ borderBottom: "none", paddingBottom: 4 }}>
      <div className="ti-cab-fila">
        <h1 style={{ margin: 0, flex: 1, color: "var(--marca)" }}>Confección</h1>
        <button type="button" className="ti-btn primario chico ti-oculto-movil" onClick={onNuevo}>
          ＋ Nuevo pedido
        </button>
      </div>
      <div className="ti-resumen">
        <button type="button" className={"ti-kpi" + marca("Activos")} onClick={() => elegir("Activos")}>
          <div className="n">{conteos.Activos}</div>
          <div className="t">En el taller</div>
        </button>
        <button
          type="button"
          className={"ti-kpi" + (conteos.Vencidos > 0 ? " peligro" : "") + marca("Vencidos")}
          onClick={() => elegir("Vencidos")}
        >
          <div className="n">{conteos.Vencidos}</div>
          <div className="t">{conteos.Vencidos === 1 ? "Vencido" : "Vencidos"}</div>
        </button>
        {esAdmin && (
          <button
            type="button"
            className={"ti-kpi ok" + marca("PorCobrar")}
            onClick={() => elegir("PorCobrar")}
            style={{ flexGrow: 1.5 }}
          >
            <div className="n" style={{ fontSize: 17, lineHeight: "22px" }}>{dinero(conteos.montoPorCobrar)}</div>
            <div className="t">Por cobrar</div>
          </button>
        )}
      </div>
      <Buscador valor={busqueda} onChange={setBusqueda} placeholder="Buscar cliente, prenda o número" />
    </div>
  );
}

function FilaPedido({
  p,
  esAdmin,
  asignaciones,
  inventario,
  setDet,
  setModal,
  setConf,
  setVisor,
  cambiarEstatus,
  onImprimir,
  onDuplicar,
  onEntregado,
}) {
  // Misma cuenta que la tarjeta del teléfono y el detalle.
  const total = totalPedido(p);
  const saldo = saldoPedido(p);
  const dias = diasPara(p.fechaEntrega);
  const cerrado = estaCerrado(p);
  const vencido = !cerrado && dias !== null && dias < 0;
  const esCFp = p.tipoDocumento === "Crédito Fiscal (pendiente datos)";
  const esCredito = !!p.tipoDocumento && p.tipoDocumento !== "Consumidor Final";
  const tallasR = resumenTallas(p);
  const itemsP = itemsResumen(p);
  const imgs = (p.imagenes || []).filter(i => imgSrc(i));
  const nFotos = imgs.length;
  // Costo real de insumo, no el contador de asignaciones que había antes:
  // saber que hay 3 compras amarradas no dice nada; saber que costaron $854
  // contra un precio de $753 sí.
  const cost = costeoPedido(p, asignaciones, inventario);
  const celda = { padding: "11px 10px", verticalAlign: "middle" };

  return (
    <tr onClick={() => setDet(p)} style={{ background: "var(--superficie)", cursor: "pointer" }}>
      <td
        className="ti-num"
        style={{
          ...celda,
          borderRadius: "12px 0 0 12px",
          borderLeft: "5px solid " + (vencido ? "var(--peligro)" : "transparent"),
          color: "var(--texto-3)",
          fontSize: 13,
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        N.º {String(p.id).padStart(4, "0")}
      </td>
      <td style={celda}>
        <div style={{ fontWeight: 800, color: "var(--marca)", fontSize: 14.5 }}>
          {p.tipoCliente === "escuela" ? "🏫 " : p.tipoCliente === "empresa" ? "🏢 " : ""}
          {p.cliente || "(sin nombre)"}
        </div>
        {p.nombreContacto && (
          <div style={{ fontSize: 12.5, color: "var(--texto-2)" }}>👤 {p.nombreContacto}</div>
        )}
        {p.costurera && p.costurera !== "(Sin asignar)" && (
          <div style={{ fontSize: 12.5, color: "var(--primario)" }}>✂️ {p.costurera}</div>
        )}
        {esAdmin && cost.n > 0 && (
          <div style={{ fontSize: 12.5, color: colorMargen(cost), fontWeight: 600 }}>
            🧵 {dinero(cost.costo)}
            {cost.hayPrecio && (
              <>
                {" · "}
                {cost.completo ? `${Math.round(cost.margenPct)}%` : "parcial"}
              </>
            )}
          </div>
        )}
      </td>
      <td style={celda}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--texto-2)", marginBottom: itemsP.length ? 4 : 0 }}>
          {p.tipoPrenda}
        </div>
        {itemsP.length ? (
          <TallasChips items={itemsP} compact />
        ) : tallasR ? (
          <div style={{ fontSize: 12.5, color: "#B85C00", fontWeight: 700 }}>{tallasR}</div>
        ) : null}
      </td>
      <td style={celda}>
        {nFotos > 0 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {imgs.slice(0, 2).map((img, i) => (
              <img
                key={i}
                src={imgSrc(img)}
                alt=""
                loading="lazy"
                onClick={e => {
                  e.stopPropagation();
                  setVisor({ imgs: imgs.map(imgSrc), idx: i });
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 8,
                  objectFit: "cover",
                  border: "1.5px solid " + (img.driveUrl ? "#a8d8a8" : "var(--borde)"),
                  cursor: "zoom-in",
                }}
              />
            ))}
            {nFotos > 2 && (
              <span style={{ fontSize: 12.5, color: "var(--texto-3)", fontWeight: 700 }}>+{nFotos - 2}</span>
            )}
          </div>
        ) : (
          <span style={{ color: "var(--borde-fuerte)" }}>—</span>
        )}
      </td>
      {esAdmin && (
        <td className="ti-num" style={{ ...celda, whiteSpace: "nowrap" }}>
          {total > 0 ? (
            <div>
              <div style={{ fontWeight: 800, color: "var(--marca)", fontSize: 14.5 }}>{dinero(total)}</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: saldo > 0.009 ? "var(--peligro)" : "var(--ok)" }}>
                {saldo > 0.009 ? "Resta " + dinero(saldo) : "Pagado"}
              </div>
            </div>
          ) : cerrado ? (
            <span style={{ color: "var(--borde-fuerte)" }}>—</span>
          ) : (
            <Etq tono="alerta">Sin precio</Etq>
          )}
          {/* El tipo de factura ya no gasta una columna: «Consumidor final»
              es lo normal y no se repite; el crédito fiscal sí se avisa. */}
          {esCredito && (
            <div style={{ marginTop: 4 }}>
              <Etq tono={esCFp ? "alerta" : "ok"}>{esCFp ? "⚠️ Crédito fiscal: faltan datos" : "Crédito fiscal"}</Etq>
            </div>
          )}
        </td>
      )}
      <td style={{ ...celda, whiteSpace: "nowrap" }}>
        {p.fechaEntrega ? (
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: vencido ? "var(--peligro)" : "var(--texto-2)", marginBottom: 3 }}>
              {fechaCorta(p.fechaEntrega)}
            </div>
            <EtiquetaEntrega fecha={p.fechaEntrega} cerrado={cerrado} />
          </div>
        ) : cerrado ? (
          <span style={{ color: "var(--borde-fuerte)" }}>—</span>
        ) : (
          <span style={{ fontSize: 12.5, color: "var(--texto-3)" }}>Sin fecha</span>
        )}
      </td>
      <td style={celda} onClick={e => e.stopPropagation()}>
        <SelectorEstatus valor={p.estatus} onChange={est => cambiarEstatus(p.id, est)} />
      </td>
      <td style={{ ...celda, borderRadius: "0 12px 12px 0" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", gap: 4 }}>
          {vencido && onEntregado && (
            <button type="button" className="ti-mini" title="Ya se entregó" onClick={() => onEntregado(p)}
              style={{ background: "var(--ok-suave)", borderColor: "#bfe5cd" }}>
              ✅
            </button>
          )}
          <WABtn p={p} esAdmin={esAdmin} />
          <button type="button" className="ti-mini" title={esAdmin ? "Imprimir recibo" : "Imprimir hoja de taller"} onClick={() => onImprimir(p)}>
            🖨️
          </button>
          <button type="button" className="ti-mini" title="Editar" onClick={() => setModal(p)}>
            ✏️
          </button>
          <button type="button" className="ti-mini" title="Duplicar pedido" onClick={() => onDuplicar(p)}>
            📑
          </button>
          {esAdmin && (
            <button type="button" className="ti-mini" title="Eliminar (va a la papelera)" onClick={() => setConf(p.id)}>
              🗑️
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function TablaYCards({
  filtrados,
  esAdmin,
  asignaciones,
  inventario,
  setDet,
  setModal,
  setSeedDuplicar,
  setConf,
  setVisor,
  cambiarEstatus,
  onImprimir,
  onEntregado,
}) {
  // Duplicar: existe en la tarjeta (teléfono) y en la fila (computadora).
  const duplicar = p => {
    // El pedido nuevo arranca limpio en todo lo que no aplica:
    // sin fotos del original (apuntaban a Drive del viejo), sin
    // costurera heredada, sin días calculados que correspondan
    // a las fechas antiguas. Sin id — FormPedido lo asigna como
    // nuevo y nextId avanza correctamente. Tampoco hereda el
    // capturaToken: dos pedidos compartían el mismo link público de
    // captura de medidas y el guardado escribía en los dos.
    const { id: _x, dias: _y, capturaToken: _z, ...resto } = p;
    const copia = {
      ...resto,
      fecha: hoy(),
      fechaInicio: "",
      fechaEntrega: "",
      fechaEntregaReal: null,
      estatus: "Corte",
      anticipo: "",
      abonos: [],
      imagenes: [],
      costurera: "(Sin asignar)",
    };
    setSeedDuplicar(copia);
    setModal("nuevo");
  };
  const headers = [
    "N.º", "Cliente", "Prenda y tallas", "Fotos",
    esAdmin ? "Precio y saldo" : null,
    "Entrega", "Estado", "",
  ].filter(h => h !== null);
  return (
    <>
      <table
        className="tabla-pedidos"
        style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 6px" }}
      >
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th
                key={i}
                style={{
                  textAlign: "left",
                  padding: "4px 10px",
                  fontSize: 12,
                  fontWeight: 700,
                  color: "var(--texto-3)",
                  letterSpacing: ".04em",
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtrados.map(p => (
            <FilaPedido
              key={p.id}
              p={p}
              esAdmin={esAdmin}
              asignaciones={asignaciones}
              inventario={inventario}
              setDet={setDet}
              setModal={setModal}
              setConf={setConf}
              setVisor={setVisor}
              onDuplicar={duplicar}
              cambiarEstatus={cambiarEstatus}
              onImprimir={onImprimir}
              onEntregado={onEntregado}
            />
          ))}
        </tbody>
      </table>
      <div className="cards-pedidos" style={{ flexDirection: "column", display: "none" }}>
        {filtrados.map(p => (
          <CardPedido
            key={p.id}
            p={p}
            esAdmin={esAdmin}
            onVer={setDet}
            onEditar={setModal}
            onCambiarEstatus={cambiarEstatus}
            onEliminar={setConf}
            onDuplicar={duplicar}
            onImprimir={ped => onImprimir(ped)}
            onVerFoto={v => setVisor(v)}
            onEntregado={onEntregado}
          />
        ))}
      </div>
    </>
  );
}

export default function SeccionPedidos({
  pedidos,
  filtrados,
  conteos,
  busqueda,
  setBusqueda,
  filtro,
  setFiltro,
  sync,
  onArchivarVencido,
  pullDist,
  onMainTouchStart,
  onMainTouchMove,
  onMainTouchEnd,
  esAdmin,
  asignaciones,
  inventario,
  setDet,
  setModal,
  setSeedDuplicar,
  setConf,
  setVisor,
  cambiarEstatus,
  onImprimir,
  nCotizaciones = 0,
  onIrACotizaciones,
}) {
  const buscando = !!String(busqueda || "").trim();
  // Tocar un filtro mientras se busca borra la búsqueda: si no, la lista
  // seguiría mostrando lo buscado y el filtro parecería no hacer nada.
  const elegir = id => {
    if (buscando) setBusqueda("");
    setFiltro(id);
  };
  const onNuevo = () => setModal("nuevo");

  const pastillas = [
    ...FILTROS_ESTADO.map(e => ({ id: e, texto: e, cuenta: conteos[e] || 0 })),
    { id: "Entregados", texto: "Entregados", cuenta: conteos.Entregados },
    // Las cotizaciones tienen su propia sección (con convertir en pedido,
    // archivar, etc.). Solo administración: llevan precios.
    ...(esAdmin && onIrACotizaciones
      ? [{ id: "__cotizaciones", texto: "Cotizaciones", cuenta: nCotizaciones, enlace: true }]
      : []),
  ];

  const hayPedidos = pedidos.some(p => !p.esCotizacion && p.estatus !== "Cotización");

  return (
    <>
      {/* Tirar hacia abajo para actualizar */}
      <div
        aria-hidden="true"
        style={{
          height: pullDist > 0 ? pullDist : 0,
          flexShrink: 0,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--primario)",
          fontWeight: 700,
          fontSize: 14,
          transition: pullDist === 0 ? "height .2s" : undefined,
        }}
      >
        {pullDist > 60 ? "↓ Suelte para actualizar" : "↓ Baje para actualizar"}
      </div>

      <div
        className="main-area ti-con-flotante"
        onTouchStart={onMainTouchStart}
        onTouchMove={onMainTouchMove}
        onTouchEnd={onMainTouchEnd}
        style={{ flex: 1, minHeight: 0, overflow: "auto", padding: 0 }}
      >
        <Encabezado
          conteos={conteos}
          esAdmin={esAdmin}
          filtro={filtro}
          buscando={buscando}
          elegir={elegir}
          busqueda={busqueda}
          setBusqueda={setBusqueda}
          onNuevo={onNuevo}
        />
        {/* Las pastillas se quedan pegadas arriba al bajar por la lista. */}
        <div style={{ position: "sticky", top: 0, zIndex: 6 }}>
          <Pastillas
            items={pastillas}
            activa={buscando ? null : filtro}
            onElegir={id => (id === "__cotizaciones" ? onIrACotizaciones() : elegir(id))}
          />
        </div>

        <div style={{ padding: "12px 12px 0" }}>
          {buscando && (
            <div style={{ fontSize: 14, color: "var(--texto-2)", margin: "0 4px 10px" }}>
              <b style={{ color: "var(--texto)" }}>{filtrados.length}</b>{" "}
              resultado{filtrados.length === 1 ? "" : "s"} de «{String(busqueda).trim()}» en todos los pedidos
            </div>
          )}
          {!buscando && filtro === "Vencidos" && filtrados.length > 0 && (
            <Aviso tono="alerta">
              Estos pedidos ya pasaron su fecha de entrega. Si alguno ya se entregó, toque{" "}
              <b>«Ya se entregó»</b> para sacarlo de la lista.
            </Aviso>
          )}
          {!buscando && filtro === "PorCobrar" && filtrados.length > 0 && (
            <Aviso tono="ok" icono="💵">
              <b>{filtrados.length}</b> pedido{filtrados.length === 1 ? "" : "s"} con saldo:{" "}
              <b>{dinero(conteos.montoPorCobrar)}</b> en total. Primero el que más debe.
            </Aviso>
          )}

          {filtrados.length === 0 ? (
            sync === "cargando" && !hayPedidos ? (
              <Vacio icono="⏳" titulo="Cargando pedidos…" />
            ) : buscando ? (
              <Vacio icono="🔍" titulo={`Nada coincide con «${String(busqueda).trim()}»`} detalle="Pruebe con otra palabra, el número del pedido o el teléfono.">
                <button type="button" className="ti-btn suave" style={{ marginTop: 14 }} onClick={() => setBusqueda("")}>
                  Borrar búsqueda
                </button>
              </Vacio>
            ) : !hayPedidos ? (
              <Vacio titulo="Todavía no hay pedidos" detalle="Registre el primero con el botón «Nuevo pedido».">
                <button type="button" className="ti-btn primario" style={{ marginTop: 14 }} onClick={onNuevo}>
                  ＋ Nuevo pedido
                </button>
              </Vacio>
            ) : filtro === "Vencidos" ? (
              <Vacio icono="🎉" titulo="Ningún pedido vencido" detalle="Todo lo que está en el taller va en tiempo." />
            ) : filtro === "PorCobrar" ? (
              <Vacio icono="💵" titulo="Nadie debe" detalle="Todos los pedidos con precio están pagados." />
            ) : (
              <Vacio titulo={`No hay pedidos ${NOMBRE_FILTRO[filtro] || `en «${filtro}»`}`}>
                {filtro !== "Activos" && (
                  <button type="button" className="ti-btn suave" style={{ marginTop: 14 }} onClick={() => elegir("Activos")}>
                    Ver los que están en el taller
                  </button>
                )}
              </Vacio>
            )
          ) : (
            <TablaYCards
              filtrados={filtrados}
              esAdmin={esAdmin}
              asignaciones={asignaciones}
              inventario={inventario}
              setDet={setDet}
              setModal={setModal}
              setSeedDuplicar={setSeedDuplicar}
              setConf={setConf}
              setVisor={setVisor}
              cambiarEstatus={cambiarEstatus}
              onImprimir={onImprimir}
              onEntregado={onArchivarVencido}
            />
          )}
        </div>
      </div>

      <button type="button" className="ti-flotante" onClick={onNuevo} aria-label="Nuevo pedido">
        <span className="mas" aria-hidden="true">＋</span>Nuevo pedido
      </button>
    </>
  );
}
