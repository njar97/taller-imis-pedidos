// Menú de abajo (teléfono): hasta 4 secciones + "Más". Si el rol solo tiene
// secciones que caben (operario), en vez de "Más" va "Salir".
//
// Renderizado en App; controlado con seccion / setSec / masOpen / setMasOpen / setRol.

import { idsVisibles } from "./lib/navItems.js";
import { pushConfirm } from "./lib/feedback.js";
import { cerrarSesion } from "./lib/auth.js";

function Item({ icono, texto, activo, bloqueado, globo, onClick }) {
  return (
    <button
      type="button"
      className={"ti-nav-item" + (activo ? " activo" : "") + (bloqueado ? " bloqueado" : "")}
      aria-current={activo ? "page" : undefined}
      onClick={onClick}
    >
      <span className="ti-nav-ico">
        {icono}
        {globo > 0 && <span className="ti-globo">{globo > 9 ? "9+" : globo}</span>}
      </span>
      <span className="ti-nav-txt">{texto}</span>
    </button>
  );
}

export default function BottomNav({
  nav,
  seccion,
  setSec,
  masOpen,
  setMasOpen,
  setRol,
  esAdmin,
  vencidosSinArchivar,
  matAgotados,
}) {
  const visibles = idsVisibles(nav);
  const navVisible = visibles.map(id => nav.find(item => item.id === id)).filter(Boolean);
  const navOculto = nav.filter(item => !visibles.includes(item.id));
  // El aviso de material agotado vivía en el botón de Inventario; ahora que
  // Inventario está dentro de "Más", el globito sale en "Más".
  const globoMas = navOculto.some(i => i.id === "inventario") ? matAgotados : 0;
  const enOculto = navOculto.some(i => i.id === seccion);

  return (
    <nav className="ti-nav" aria-label="Secciones">
      {navVisible.map(item => {
        const bloqueado = item.pronto || (item.soloAdmin && !esAdmin);
        const globo =
          item.id === "pedidos" ? vencidosSinArchivar.length :
          item.id === "inventario" ? matAgotados : 0;
        return (
          <Item
            key={item.id}
            icono={item.icon}
            texto={item.label}
            activo={seccion === item.id}
            bloqueado={bloqueado}
            globo={globo}
            onClick={() => {
              if (bloqueado) return;
              setSec(item.id);
              setMasOpen(false);
            }}
          />
        );
      })}
      {navOculto.length > 0 ? (
        <Item
          icono="☰"
          texto="Más"
          activo={masOpen || enOculto}
          globo={globoMas}
          onClick={() => setMasOpen(true)}
        />
      ) : (
        <Item
          icono="🚪"
          texto="Salir"
          onClick={async () => {
            // Se pregunta antes: salir sin querer obliga a volver a entrar.
            const ok = await pushConfirm({ titulo: "Cerrar sesión", msg: "¿Salir de la app?", okLabel: "Sí, salir" });
            if (!ok) return;
            await cerrarSesion();
            setRol(null);
          }}
        />
      )}
    </nav>
  );
}
