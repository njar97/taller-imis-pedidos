// Ventana genérica: en teléfono sube desde abajo y ocupa casi toda la pantalla;
// en computadora queda centrada. El título y la ✕ se quedan fijos arriba aunque
// el contenido sea largo (antes se iban con el contenido y había que subir todo
// para cerrar). Se usa en el detalle del pedido, los formularios, etc.
//
// Para dejar botones fijos abajo, el contenido puede terminar con un
// <div className="ti-barra">…</div> (ver estilos.css).

export function Modal({ title, onClose, children }) {
  return (
    <div className="ti-modal-velo">
      <div className="ti-modal" role="dialog" aria-modal="true">
        <div className="ti-modal-cab">
          <h2>{title}</h2>
          <button type="button" className="ti-modal-cerrar" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="ti-modal-cuerpo">{children}</div>
      </div>
    </div>
  );
}
