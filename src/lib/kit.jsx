// Piezas de diseño compartidas (dic-2026). Van con las clases de estilos.css.
// Lo que antes cada pantalla dibujaba a su manera (selector de estado, filtros,
// avisos, botones) sale de acá, para que todo se vea y se comporte igual.

import { EC, opcionesEstatus } from "./constants.js";

/** Selector de estado de un pedido: pastilla del color del estado. Muestra
 *  SIEMPRE el estado real, aunque sea uno viejo que ya no está en la lista. */
export function SelectorEstatus({ valor, onChange, grande = false, conCotizacion = false, colores = EC, opciones, etiqueta = "Estado del pedido" }) {
  const ops = opciones || opcionesEstatus(valor, { conCotizacion });
  const c = colores[valor] || { bg: "#ECE8F2", fg: "#4A4458" };
  return (
    <select
      className={"ti-estado" + (grande ? " grande" : "")}
      aria-label={etiqueta}
      value={valor || ""}
      onChange={e => onChange(e.target.value)}
      onClick={e => e.stopPropagation()}
      style={{ backgroundColor: c.bg, color: c.fg }}
    >
      {ops.map(e => <option key={e} value={e}>{e}</option>)}
    </select>
  );
}

/** Fila de pastillas de filtro. items: [{ id, texto, cuenta, tono, enlace }] */
export function Pastillas({ items, activa, onElegir }) {
  return (
    <div className="ti-pastillas" role="tablist">
      {items.map(it => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={activa === it.id}
          className={
            "ti-pastilla" +
            (activa === it.id ? " activa" : "") +
            (it.tono === "peligro" ? " peligro" : "") +
            (it.enlace ? " enlace" : "")
          }
          onClick={() => onElegir(it.id)}
        >
          {it.texto}
          {it.cuenta != null && <span className="c">{it.cuenta}</span>}
          {it.enlace && <span aria-hidden="true">→</span>}
        </button>
      ))}
    </div>
  );
}

/** Etiqueta chica de color: "Hoy", "Venció hace 3 días", "Pagado". */
export function Etq({ tono, children, title }) {
  return <span className={"ti-etq" + (tono ? " " + tono : "")} title={title}>{children}</span>;
}

/** Aviso dentro de una pantalla. tono: info (por defecto) | alerta | peligro | ok */
export function Aviso({ tono, icono, children, style }) {
  const ico = icono || (tono === "peligro" ? "⛔" : tono === "alerta" ? "⚠️" : tono === "ok" ? "✅" : "ℹ️");
  return (
    <div className={"ti-aviso" + (tono ? " " + tono : "")} style={style}>
      <span className="ico" aria-hidden="true">{ico}</span>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

/** Pantalla o lista sin nada que mostrar. */
export function Vacio({ icono = "🧵", titulo, detalle, children }) {
  return (
    <div className="ti-vacio">
      <div className="ico" aria-hidden="true">{icono}</div>
      <div className="t">{titulo}</div>
      {detalle && <div className="s">{detalle}</div>}
      {children}
    </div>
  );
}

/** Buscador con lupa y botón de limpiar. */
export function Buscador({ valor, onChange, placeholder = "Buscar…" }) {
  return (
    <div className="ti-buscar">
      <span className="lupa" aria-hidden="true">🔍</span>
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        value={valor}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {valor ? (
        <button type="button" className="limpiar" aria-label="Borrar lo escrito" onClick={() => onChange("")}>✕</button>
      ) : null}
    </div>
  );
}
