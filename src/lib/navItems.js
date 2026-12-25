// Definición de los items de navegación del shell.
// El admin ve todas las secciones; cada rol "operario_*" sólo ve la suya.
//
// Se devuelve un array de items con shape { id, label, icon, soloAdmin? }.

const ADMIN_NAV = [
  { id: "pedidos",      label: "Confección",   icon: "✂️" },
  { id: "cotizaciones", label: "Cotizaciones", icon: "🧮", soloAdmin: true },
  { id: "bordados",     label: "Bordados",     icon: "🪡" },
  { id: "cuellos",      label: "Cuellos",      icon: "🧶" },
  { id: "calendario",   label: "Calendario",   icon: "📅" },
  { id: "clientes",     label: "Clientes",     icon: "👥" },
  { id: "catalogo",     label: "Catálogo",     icon: "🧵" },
  { id: "inventario",   label: "Inventario",   icon: "📦", soloAdmin: true },
  { id: "impresos",     label: "Impresos",     icon: "🖨️", soloAdmin: true },
  { id: "estadisticas", label: "Estadísticas", icon: "📊" },
  { id: "papelera",     label: "Papelera",     icon: "🗑️", soloAdmin: true },
  { id: "config",       label: "Configuración",icon: "⚙️", soloAdmin: true },
];

const NAV_OPERARIO = {
  pedidos:  { id: "pedidos",  label: "Confección", icon: "✂️" },
  bordados: { id: "bordados", label: "Bordados",   icon: "🪡" },
  cuellos:  { id: "cuellos",  label: "Cuellos",    icon: "🧶" },
};

// Menú de abajo (teléfono): caben 4 secciones + "Más". Se toman las primeras 4
// de esta lista que el rol tenga. Antes eran Confección, Bordados, Cuellos e
// Inventario; las cotizaciones —un tercio de todo lo que se registra— quedaban
// escondidas en "Más" y Cuellos (casi sin uso) ocupaba un lugar.
const PRIORIDAD_ABAJO = ["pedidos", "cotizaciones", "bordados", "calendario", "cuellos", "inventario"];
const CUANTOS_ABAJO = 4;

/** Ids de las secciones que van en el menú de abajo para ESTE menú (rol). */
export function idsVisibles(nav) {
  const ids = (nav || []).map(n => n.id);
  return PRIORIDAD_ABAJO.filter(id => ids.includes(id)).slice(0, CUANTOS_ABAJO);
}

// Compatibilidad: lo que quedaba importando la lista fija.
export const NAV_IDS_VISIBLES = PRIORIDAD_ABAJO.slice(0, CUANTOS_ABAJO);

export function getNavItems(rol, esAdmin) {
  if (esAdmin) return ADMIN_NAV;
  // "operario" sin módulo específico → muestra los 3 (usado en vista previa admin)
  if (rol === "operario") return Object.values(NAV_OPERARIO);
  const modulo = (rol || "").startsWith("operario_")
    ? rol.replace("operario_", "")
    : null;
  return [NAV_OPERARIO[modulo] || NAV_OPERARIO.pedidos];
}
