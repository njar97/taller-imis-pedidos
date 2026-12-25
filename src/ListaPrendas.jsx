// Lista de prendas por persona (uniformes de escuela/empresa). Cada persona
// puede tener N prendas (saco + pantalón + quepi, p. ej.) cada una con su
// tipo, talla, precio. También tabla alternativa de "personas internas".
//
// Backwards compat: personas guardadas con shape viejo {nombre, talla,
// precio} se normalizan al renderizar a {nombre, prendas:[{...}]}. Al
// guardar escribimos ambos formatos (prendas[] + talla/precio derivados
// de la primera prenda) para que código que aún lee shape viejo siga
// funcionando.

import { pushConfirm } from "./lib/feedback.js";

import { useState } from "react";

// Constantes de tallas y medidas (eran top-level en main.js).
// Las dos listas de tallas eran idénticas, las reusamos.
const TODAS_TALLAS = [
  "XS", "S", "M", "L", "XL", "2XL", "3XL",
  "2", "4", "6", "8", "10", "12", "14",
  "34", "36", "38", "40", "42", "44", "46", "48",
  "A medida",
];

const MEDS_LISTA = [
  { k: "pecho",   l: "Pecho" },
  { k: "cintura", l: "Cintura" },
  { k: "cadera",  l: "Cadera" },
  { k: "hombro",  l: "Hombro" },
  { k: "largo",   l: "Largo" },
  { k: "manga",   l: "Manga" },
];

// Medidas específicas por subtipo de prenda (uniforme completo)
const PANTALON_MEDS = [
  { k: "cintura", l: "Cintura" }, { k: "base",    l: "Base" },
  { k: "muslo",   l: "Muslo" },   { k: "largo",   l: "Largo" },
  { k: "rodilla", l: "Rodilla" }, { k: "ruedo",   l: "Ruedo" },
  { k: "tiroD",   l: "Tiro Del." },{ k: "tiroT",  l: "Tiro Tras." },
];
const CHAQUETA_MEDS = [
  { k: "hombro",  l: "Hombro" },  { k: "pecho",   l: "Pecho" },
  { k: "cintura", l: "Cintura" }, { k: "cadera",  l: "Cadera" },
  { k: "largo",   l: "Largo" },   { k: "sisa",    l: "Sisa" },
  { k: "manga",   l: "Manga" },   { k: "puno",    l: "Puño" },
  { k: "cuello",  l: "Cuello" },  { k: "escote",  l: "Escote" },
  { k: "costado", l: "Costado" }, { k: "alto",    l: "Alto" },
  { k: "talle",   l: "Talle" },   { k: "sep",     l: "Sep." },
  { k: "ctcodo",  l: "Ct.Codo" }, { k: "altcodo", l: "Alt.Codo" },
];
const QUEPI_MEDS = [
  { k: "contornoCabeza", l: "Contorno cabeza" },
];

// ¿Algún valor real en medidas? Soporta estructura plana y anidada.
const hasMeds = m => {
  if (!m) return false;
  return Object.values(m).some(v =>
    v != null && (typeof v !== "object" ? !!v : Object.values(v).some(Boolean))
  );
};

const MEDIDAS_PERS = ["Hombro", "Pecho", "Cintura", "Cadera", "Largo", "Manga"];

// Estilos compartidos
const INP_LP = {
  padding: "6px 8px",
  borderRadius: 6,
  border: "1px solid #e0e0e0",
  fontSize: 13,
  outline: "none",
  fontFamily: "inherit",
  background: "#fff",
  width: "100%",
};

const INP_TP = { ...INP_LP, padding: "5px 6px" };

const MLAB = {
  fontSize: 11,
  fontWeight: 700,
  color: "#888",
  marginBottom: 2,
  display: "block",
  textTransform: "uppercase",
};

// ── ListaPrendas ─────────────────────────────────────────

// Una prenda dentro de una persona. `tipoDefault` viene del tipoPrenda
// elegido en la sección "Prenda" del form (Traje/Conjunto, Filipina, etc).
// Se pre-rellena para evitar tipear el mismo tipo en cada prenda nueva.
// El user puede editarlo libremente después (ej. Saco / Pantalón / Quepi).
const PRENDA_BASE = (tipoDefault = "") => ({
  id: Date.now() + Math.random(),
  tipo: tipoDefault,
  talla: "",
  precio: null,
  spec: "",
});

// Una persona (alumno, empleado, beneficiario). Su primera prenda hereda
// el tipoDefault — la idea es que al "+ Persona" la prenda ya viene con
// el tipo correcto en la mayoría de los casos.
const PERSONA_BASE = (tipoDefault = "") => ({
  id: Date.now() + Math.random(),
  nombre: "",
  prendas: [PRENDA_BASE(tipoDefault)],
  medidas: {},
  cargo: "",
  gafete: "",
});

// Convierte una persona en shape viejo (con talla/precio sueltos, sin
// prendas[]) al shape nuevo. Idempotente: si ya tiene prendas[], no toca.
function normalizar(p) {
  if (Array.isArray(p.prendas) && p.prendas.length > 0) {
    return p;
  }
  const prenda = PRENDA_BASE();
  if (p.talla) prenda.talla = p.talla;
  if (p.precio != null && p.precio !== "") prenda.precio = p.precio;
  return { ...p, prendas: [prenda] };
}

// Agrupa prendas idénticas (mismo tipo + talla + precio + spec). Devuelve
// un array de grupos {tipo, talla, precio, spec, qty, ids}. Usado tanto
// para mostrar como para editar — al cambiar cantidad o tipo del grupo,
// se replican los cambios a todas las ids del grupo.
export function agruparPrendas(prendas) {
  const mapa = new Map();
  for (const pr of prendas || []) {
    const key = JSON.stringify([
      pr.tipo || "",
      pr.talla || "",
      pr.precio,
      pr.spec || "",
    ]);
    if (!mapa.has(key)) {
      mapa.set(key, {
        tipo: pr.tipo || "",
        talla: pr.talla || "",
        precio: pr.precio,
        spec: pr.spec || "",
        qty: 0,
        ids: [],
      });
    }
    const g = mapa.get(key);
    g.qty++;
    g.ids.push(pr.id);
  }
  return [...mapa.values()];
}

// Al persistir, también escribe talla y precio derivados (de la primera
// prenda y la suma total) para retrocompatibilidad con código que aún
// lee el shape viejo (impresión, detalle de pedido, búsqueda).
function persistible(p) {
  const primera = (p.prendas || [])[0] || {};
  const total = (p.prendas || []).reduce(
    (s, pr) => s + (parseFloat(pr.precio) || 0),
    0
  );
  return {
    ...p,
    talla: primera.talla || "",
    precio: total > 0 ? total : null,
  };
}

export function ListaPrendas({ items, onChange, tipoPrendaDefault = "" }) {
  const [expandida, setExp] = useState(null);

  // Normaliza al render — items pueden venir en shape viejo o nuevo.
  const lista = (items || []).map(normalizar);

  // Cualquier mutación pasa por escribir → garantiza derivados.
  const escribir = nuevaLista => onChange(nuevaLista.map(persistible));

  const agregar = () => {
    const nueva = PERSONA_BASE(tipoPrendaDefault);
    escribir([...lista, nueva]);
    setExp(nueva.id);
  };
  const quitar = id => {
    escribir(lista.filter(p => p.id !== id));
    if (expandida === id) setExp(null);
  };
  const editar = (id, k, v) =>
    escribir(lista.map(p => (p.id === id ? { ...p, [k]: v } : p)));
  const editMed = (id, k, v) =>
    escribir(
      lista.map(p =>
        p.id === id ? { ...p, medidas: { ...p.medidas, [k]: v } } : p
      )
    );
  const editMedNested = (id, subtipo, k, v) =>
    escribir(
      lista.map(p =>
        p.id === id
          ? { ...p, medidas: { ...p.medidas, [subtipo]: { ...(p.medidas?.[subtipo] || {}), [k]: v } } }
          : p
      )
    );

  // Operaciones sobre prendas individuales dentro de una persona
  const agregarPrenda = personaId =>
    escribir(
      lista.map(p =>
        p.id === personaId
          ? { ...p, prendas: [...p.prendas, PRENDA_BASE(tipoPrendaDefault)] }
          : p
      )
    );

  // Quita todas las entries que conforman un grupo (saco/pantalón/etc).
  const quitarGrupo = (personaId, ids) =>
    escribir(
      lista.map(p => {
        if (p.id !== personaId) return p;
        const nuevas = p.prendas.filter(pr => !ids.includes(pr.id));
        // Mínimo 1 prenda por persona — si quitar el grupo dejaría 0,
        // dejamos una prenda en blanco como placeholder.
        return {
          ...p,
          prendas: nuevas.length > 0 ? nuevas : [PRENDA_BASE(tipoPrendaDefault)],
        };
      })
    );

  // Aplica un cambio (tipo / talla / precio / spec) a TODAS las entries
  // del grupo. Si el cambio hace que dos grupos coincidan, el render los
  // mergea automáticamente en el siguiente cycle.
  const editarGrupo = (personaId, ids, k, v) =>
    escribir(
      lista.map(p =>
        p.id === personaId
          ? {
              ...p,
              prendas: p.prendas.map(pr =>
                ids.includes(pr.id) ? { ...pr, [k]: v } : pr
              ),
            }
          : p
      )
    );

  // Cambia la cantidad de un grupo: agrega entries duplicadas o quita
  // entries existentes hasta llegar al nuevo total.
  const cambiarQtyGrupo = (personaId, grupo, nuevaQty) => {
    const n = Math.max(0, parseInt(nuevaQty) || 0);
    escribir(
      lista.map(p => {
        if (p.id !== personaId) return p;
        const fuera = p.prendas.filter(pr => !grupo.ids.includes(pr.id));
        const dentro = p.prendas.filter(pr => grupo.ids.includes(pr.id));
        let nuevas;
        if (n === 0) {
          nuevas = fuera.length > 0 ? fuera : [PRENDA_BASE(tipoPrendaDefault)];
        } else if (n < dentro.length) {
          // Quitar las últimas (n - dentro.length) entries del grupo
          nuevas = [...fuera, ...dentro.slice(0, n)];
        } else if (n > dentro.length) {
          // Agregar (n - dentro.length) entries clonadas
          const extra = [];
          for (let i = 0; i < n - dentro.length; i++) {
            extra.push({
              id: Date.now() + Math.random() + i,
              tipo: grupo.tipo,
              talla: grupo.talla,
              precio: grupo.precio,
              spec: grupo.spec,
            });
          }
          nuevas = [...fuera, ...dentro, ...extra];
        } else {
          nuevas = p.prendas;
        }
        return { ...p, prendas: nuevas };
      })
    );
  };

  const copiarMedidas = id => {
    const idx = lista.findIndex(p => p.id === id);
    if (idx <= 0) return;
    const prev = lista[idx - 1].medidas || {};
    if (!hasMeds(prev)) return;
    escribir(
      lista.map(p => (p.id === id ? { ...p, medidas: JSON.parse(JSON.stringify(prev)) } : p))
    );
  };

  // Resumen agregado de todas las prendas de todas las personas
  const resumenTallas = {};
  let totalPzas = 0;
  let totalPrecio = 0;
  lista.forEach(p => {
    (p.prendas || []).forEach(pr => {
      if (pr.talla) {
        resumenTallas[pr.talla] = (resumenTallas[pr.talla] || 0) + 1;
        totalPzas++;
      }
      const px = parseFloat(pr.precio || 0);
      if (!isNaN(px)) totalPrecio += px;
    });
  });
  const conMedidas = lista.filter(p => hasMeds(p.medidas)).length;

  // Aplica la primera talla con valor a todas las prendas sin talla.
  const igualarTalla = () => {
    const primera = lista
      .flatMap(p => p.prendas || [])
      .find(pr => pr.talla)?.talla;
    if (!primera) return;
    escribir(
      lista.map(p => ({
        ...p,
        prendas: (p.prendas || []).map(pr =>
          pr.talla ? pr : { ...pr, talla: primera }
        ),
      }))
    );
  };

  const limpiar = async () => {
    const ok = await pushConfirm({
      titulo: "Limpiar lista",
      msg: "¿Borrar toda la lista de personas? Esto no se puede deshacer.",
      okLabel: "Sí, limpiar",
      danger: true,
    });
    if (ok) onChange([]);
  };

  return (
    <div style={{ border: "1.5px solid #fde0b8", borderRadius: 10, overflow: "hidden" }}>
      {/* Header con resumen y botón agregar */}
      <div
        style={{
          background: "#FFF3E0",
          padding: "10px 14px",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#E67E22" }}>
            👥 {lista.length} persona{lista.length !== 1 ? "s" : ""} · {totalPzas} prenda
            {totalPzas !== 1 ? "s" : ""}
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
            {Object.entries(resumenTallas).map(([t, n]) => (
              <span
                key={t}
                style={{
                  background: "#E67E22",
                  color: "#fff",
                  borderRadius: 12,
                  padding: "1px 8px",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {t}: {n}
              </span>
            ))}
            {conMedidas > 0 && (
              <span
                style={{
                  background: "#1A5276",
                  color: "#fff",
                  borderRadius: 12,
                  padding: "1px 8px",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                📐 {conMedidas} con medidas
              </span>
            )}
            {totalPrecio > 0 && (
              <span
                style={{
                  background: "#27AE60",
                  color: "#fff",
                  borderRadius: 12,
                  padding: "1px 8px",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                💰 ${totalPrecio.toFixed(2)}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={agregar}
          style={{
            padding: "7px 14px",
            borderRadius: 8,
            border: "none",
            background: "#E67E22",
            color: "#fff",
            cursor: "pointer",
            fontSize: 13,
            fontWeight: 800,
            flexShrink: 0,
          }}
        >
          + Persona
        </button>
      </div>

      {/* Lista de personas — cards expandibles */}
      {lista.length === 0 ? (
        <div style={{ textAlign: "center", padding: "24px 0", color: "#827D8A", fontSize: 13 }}>
          Presiona <strong style={{ color: "#E67E22" }}>+ Persona</strong> para registrar la
          primera
        </div>
      ) : (
        <div>
          {lista.map((p, i) => {
            const abierto = expandida === p.id;
            const tieneMeds = hasMeds(p.medidas);
            const hayPrev = i > 0 && hasMeds(lista[i - 1].medidas);
            const totalPersona = (p.prendas || []).reduce(
              (s, pr) => s + (parseFloat(pr.precio || 0) || 0),
              0
            );
            const resumenPrendas = agruparPrendas(p.prendas)
              .filter(g => g.tipo || g.talla)
              .map(g => {
                const etiqueta = [g.tipo, g.talla].filter(Boolean).join(" ");
                return g.qty > 1 ? `${g.qty}× ${etiqueta}` : etiqueta;
              })
              .join(" · ");
            return (
              <div key={p.id} style={{ borderBottom: "1px solid #fde0b8" }}>
                {/* Header de la persona — siempre visible, click expande */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 12px",
                    background: i % 2 === 0 ? "#fff" : "#fffbf6",
                    cursor: "pointer",
                  }}
                  onClick={() => setExp(abierto ? null : p.id)}
                >
                  <div
                    style={{
                      fontSize: 12.5,
                      color: "#8C8794",
                      fontWeight: 700,
                      width: 16,
                      textAlign: "center",
                      flexShrink: 0,
                    }}
                  >
                    {i + 1}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: "#2C1654", fontSize: 13 }}>
                      {p.nombre || `Persona ${i + 1}`}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "#888",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {(p.prendas || []).length} prenda
                      {(p.prendas || []).length !== 1 ? "s" : ""}
                      {resumenPrendas ? ` · ${resumenPrendas}` : ""}
                      {totalPersona > 0 ? ` · $${totalPersona.toFixed(2)}` : ""}
                      {tieneMeds ? " · 📐" : ""}
                    </div>
                  </div>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      quitar(p.id);
                    }}
                    title="Quitar persona"
                    style={{
                      padding: "4px 6px",
                      borderRadius: 6,
                      border: "none",
                      background: "none",
                      cursor: "pointer",
                      fontSize: 16,
                      color: "#e0e0e0",
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                  <span style={{ fontSize: 12, color: "#77727F", fontWeight: 700, flexShrink: 0 }}>
                    {abierto ? "▲" : "▼"}
                  </span>
                </div>

                {/* Contenido expandido — nombre, prendas, medidas, cargo/gafete */}
                {abierto && (
                  <div
                    style={{
                      padding: "12px 14px",
                      background: "#fcfcfc",
                      borderTop: "1px solid #f0f0f0",
                    }}
                  >
                    <div style={{ marginBottom: 10 }}>
                      <label style={MLAB}>Nombre</label>
                      <input
                        value={p.nombre}
                        onChange={e => editar(p.id, "nombre", e.target.value)}
                        placeholder="Nombre completo"
                        style={INP_LP}
                      />
                    </div>

                    {/* Prendas de esta persona — agrupadas por tipo+talla+precio */}
                    <div style={MLAB}>Prendas</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 6 }}>
                      {agruparPrendas(p.prendas).map(g => (
                        <div
                          key={g.ids[0]}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            background: "#fff",
                            border: "1px solid #fde0b8",
                            borderRadius: 8,
                            padding: "6px 8px",
                            gap: 4,
                          }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 64px 70px 60px 22px",
                              gap: 6,
                              alignItems: "center",
                            }}
                          >
                            <input
                              value={g.tipo}
                              onChange={e => editarGrupo(p.id, g.ids, "tipo", e.target.value)}
                              placeholder="Ej: Saco, Pantalón, Quepi"
                              style={INP_LP}
                            />
                            <select
                              value={g.talla}
                              onChange={e => editarGrupo(p.id, g.ids, "talla", e.target.value)}
                              style={{
                                ...INP_LP,
                                cursor: "pointer",
                                color: g.talla ? "#2C1654" : "#aaa",
                              }}
                            >
                              <option value="">Talla (opc.)</option>
                              {TODAS_TALLAS.map(t => (
                                <option key={t}>{t}</option>
                              ))}
                            </select>
                            <div style={{ position: "relative" }}>
                              <span
                                style={{
                                  position: "absolute",
                                  left: 6,
                                  top: "50%",
                                  transform: "translateY(-50%)",
                                  fontSize: 12.5,
                                  color: "#27AE60",
                                  fontWeight: 700,
                                  pointerEvents: "none",
                                }}
                              >
                                $
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                value={g.precio != null ? g.precio : ""}
                                onChange={e => {
                                  // Sanitizar: si parseFloat da NaN (input
                                  // raro), guardar null. Evita "$NaN" en los
                                  // totales del PDF/WhatsApp.
                                  const v = e.target.value.trim();
                                  if (v === "") {
                                    editarGrupo(p.id, g.ids, "precio", null);
                                    return;
                                  }
                                  const n = parseFloat(v);
                                  editarGrupo(p.id, g.ids, "precio", Number.isFinite(n) ? n : null);
                                }}
                                placeholder="—"
                                style={{
                                  ...INP_LP,
                                  paddingLeft: 16,
                                  color: "#27AE60",
                                  fontWeight: 700,
                                }}
                              />
                            </div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 2,
                                border: "1.5px solid #E67E22",
                                borderRadius: 6,
                                overflow: "hidden",
                                background: "#fff",
                              }}
                            >
                              <button
                                onClick={() => cambiarQtyGrupo(p.id, g, g.qty - 1)}
                                disabled={g.qty <= 1}
                                title="Quitar uno"
                                style={{
                                  width: 18,
                                  border: "none",
                                  background: "transparent",
                                  color: g.qty <= 1 ? "#ddd" : "#E67E22",
                                  cursor: g.qty <= 1 ? "not-allowed" : "pointer",
                                  fontWeight: 800,
                                  fontSize: 14,
                                  lineHeight: 1,
                                  padding: 0,
                                }}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                value={g.qty}
                                onChange={e =>
                                  cambiarQtyGrupo(p.id, g, parseInt(e.target.value) || 1)
                                }
                                style={{
                                  width: 22,
                                  textAlign: "center",
                                  border: "none",
                                  outline: "none",
                                  fontSize: 13,
                                  fontWeight: 800,
                                  color: "#E67E22",
                                  background: "transparent",
                                  padding: 0,
                                }}
                              />
                              <button
                                onClick={() => cambiarQtyGrupo(p.id, g, g.qty + 1)}
                                title="Sumar uno"
                                style={{
                                  width: 18,
                                  border: "none",
                                  background: "transparent",
                                  color: "#E67E22",
                                  cursor: "pointer",
                                  fontWeight: 800,
                                  fontSize: 14,
                                  lineHeight: 1,
                                  padding: 0,
                                }}
                              >
                                +
                              </button>
                            </div>
                            <button
                              onClick={() => quitarGrupo(p.id, g.ids)}
                              title="Quitar todo el grupo"
                              style={{
                                padding: 0,
                                border: "none",
                                background: "none",
                                cursor: "pointer",
                                fontSize: 16,
                                color: "#e0e0e0",
                                lineHeight: 1,
                              }}
                            >
                              ×
                            </button>
                          </div>
                          <input
                            value={g.spec}
                            onChange={e => editarGrupo(p.id, g.ids, "spec", e.target.value)}
                            placeholder="Nota / color / detalle (opcional)"
                            style={{
                              ...INP_LP,
                              fontSize: 12.5,
                              padding: "4px 8px",
                              background: "#fafafa",
                              color: "#666",
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => agregarPrenda(p.id)}
                      style={{
                        padding: "5px 12px",
                        borderRadius: 6,
                        border: "1.5px dashed #E67E22",
                        background: "#fff",
                        color: "#E67E22",
                        cursor: "pointer",
                        fontSize: 12.5,
                        fontWeight: 700,
                        marginBottom: 12,
                      }}
                    >
                      + Agregar prenda
                    </button>

                    {/* Medidas — flat para prendas genéricas, nested para uniformes */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <label style={MLAB}>📐 Medidas (cm)</label>
                      {hayPrev && (
                        <button
                          onClick={() => copiarMedidas(p.id)}
                          style={{ fontSize: 12, color: "#1A5276", background: "#fff", border: "1px solid #1A5276", borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontWeight: 700 }}
                        >
                          Copiar de persona anterior
                        </button>
                      )}
                    </div>
                    {(() => {
                      const ms = p.medidas || {};
                      const tipos = (p.prendas || []).map(pr => (pr.tipo || "").toLowerCase());
                      const showPant = tipos.some(t => /pantalon|pantalón/.test(t)) || !!ms.pantalon;
                      const showChaq = tipos.some(t => /chaqueta|saco|blazer/.test(t)) || !!ms.chaqueta;
                      const showQue  = tipos.some(t => /quepi|quepí/.test(t)) || !!ms.quepi;
                      if (!showPant && !showChaq && !showQue) {
                        return (
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 10 }}>
                            {MEDS_LISTA.map(m => (
                              <div key={m.k}>
                                <label style={MLAB}>{m.l}</label>
                                <input type="number" inputMode="decimal"
                                  value={ms[m.k] || ""}
                                  onChange={e => editMed(p.id, m.k, e.target.value)}
                                  placeholder="—"
                                  style={{ ...INP_LP, textAlign: "center", padding: "6px 4px" }}
                                />
                              </div>
                            ))}
                          </div>
                        );
                      }
                      const seccion = (titulo, color, fields, subtipo) => (
                        <div key={subtipo} style={{ marginBottom: 8 }}>
                          <div style={{ ...MLAB, color, marginBottom: 3 }}>{titulo}</div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "4px 6px" }}>
                            {fields.map(m => (
                              <div key={m.k}>
                                <label style={{ ...MLAB, fontSize: 11 }}>{m.l}</label>
                                <input type="number" inputMode="decimal"
                                  value={(ms[subtipo] || {})[m.k] || ""}
                                  onChange={e => editMedNested(p.id, subtipo, m.k, e.target.value)}
                                  placeholder="—"
                                  style={{ ...INP_LP, textAlign: "center", padding: "5px 2px", fontSize: 12.5 }}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                      return (
                        <div style={{ marginBottom: 10 }}>
                          {showPant && seccion("Pantalón", "#7D6608", PANTALON_MEDS, "pantalon")}
                          {showChaq && seccion("Chaqueta", "#6C3483", CHAQUETA_MEDS, "chaqueta")}
                          {showQue  && seccion("Quepi",    "#1A5276", QUEPI_MEDS,    "quepi")}
                        </div>
                      );
                    })()}

                    {/* Cargo + gafete */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <div>
                        <label style={MLAB}>Cargo / área (opcional)</label>
                        <input
                          value={p.cargo || ""}
                          onChange={e => editar(p.id, "cargo", e.target.value)}
                          placeholder="Ej: administración, docente"
                          style={INP_LP}
                        />
                      </div>
                      <div>
                        <label style={MLAB}>Talla taller (opcional)</label>
                        <input
                          value={p.gafete || ""}
                          onChange={e => editar(p.id, "gafete", e.target.value)}
                          placeholder="Ej: 20, 24..."
                          style={{ ...INP_LP, textAlign: "center" }}
                        />
                      </div>
                    </div>

                    {/* Dinero y facturación por persona. Antes solo se podían
                        tocar desde el link público de captura (sin login);
                        acá es donde el admin los espera. */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                      <div>
                        <label style={MLAB}>Abono de esta persona ($)</label>
                        <input
                          inputMode="decimal"
                          value={(p.medidas || {}).abono ?? ""}
                          onChange={e => {
                            const meds = { ...(p.medidas || {}) };
                            if (e.target.value === "") delete meds.abono;
                            else meds.abono = e.target.value;
                            editar(p.id, "medidas", meds);
                          }}
                          placeholder="0.00"
                          style={{ ...INP_LP, textAlign: "right" }}
                        />
                      </div>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "#B9770E", cursor: "pointer", paddingTop: 18 }}>
                        <input
                          type="checkbox"
                          checked={!!p.noFactura}
                          onChange={e => editar(p.id, "noFactura", e.target.checked)}
                          style={{ width: 18, height: 18, accentColor: "#E67E22", cursor: "pointer" }}
                        />
                        Pago aparte (no entra en factura)
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer con resumen + acciones */}
      {lista.length > 0 && (
        <div
          style={{
            padding: "8px 14px",
            background: "#fffbf6",
            borderTop: "1px solid #fde0b8",
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "#77727F", flex: 1 }}>
            {lista.filter(p => p.nombre).length} con nombre · {totalPzas} prendas ·{" "}
            {conMedidas} con medidas
            {totalPrecio > 0 ? ` · Total: $${totalPrecio.toFixed(2)}` : ""}
          </span>
          <button
            onClick={igualarTalla}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1.5px solid #E67E22",
              background: "#fff",
              color: "#E67E22",
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            Igualar talla
          </button>
          <button
            onClick={limpiar}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1.5px solid #fdd",
              background: "#fff8f8",
              color: "#DC3545",
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            Limpiar
          </button>
        </div>
      )}
    </div>
  );
}

// ── TablaPersonasInternas ────────────────────────────────

const PERS_BASE = {
  id: 0,
  nombre: "",
  cargo: "",
  gafete: "",
  talla: "",
  medidas: {},
};

const TH_BASE = {
  padding: "6px 10px",
  textAlign: "left",
  fontSize: 12,
  fontWeight: 700,
  color: "#1A5276",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};

export function TablaPersonasInternas({ personas, onChange, tipoPrenda }) {
  const [verMedidas, setVerMedidas] = useState(false);

  const lista = personas || [];

  const agregar = () => onChange([...lista, { ...PERS_BASE, id: Date.now() }]);
  const quitar = id => onChange(lista.filter(p => p.id !== id));
  const editar = (id, key, val) =>
    onChange(lista.map(p => (p.id === id ? { ...p, [key]: val } : p)));
  const editarMedida = (id, k, val) =>
    onChange(lista.map(p => (p.id === id ? { ...p, medidas: { ...p.medidas, [k]: val } } : p)));

  // Esta parte del archivo se mantiene como está — no se usa desde la app
  // según comentario en main.jsx pero la dejo por compatibilidad.
  return null;
}
