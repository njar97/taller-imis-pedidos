
import "./estilos.css";
import { FILTRO_INICIAL, listarPedidos, contarPedidos, esPedidoFirme, esVencido } from "./lib/listaPedidos.js";
import { useAtras } from "./lib/atras.js";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";

// Lector de archivos de bordado (.dst/.pes/.jef/.emb) en chunk lazy.
// Importar bajo demanda con: (await import("./leerBordado.js")).leerMetadataBordado
const cargarLectorBordado = () => import("./leerBordado.js").then(m => m.leerMetadataBordado);

// Vista de Papelera (admin, lazy)
const SeccionPapeleraLazy = lazy(() => import("./SeccionPapelera.jsx"));

// Pantalla de login (decompilada a JSX legible)
import PantallaLogin, { EntrandoEspera } from "./PantallaLogin.jsx";
import PantallaHuella from "./PantallaHuella.jsx";
import PantallaCaptura from "./PantallaCaptura.jsx";
import { necesitaDesbloqueo } from "./lib/biometria.js";
import { guardarClienteFiscal } from "./lib/clientesFiscales.js";

// Modo captura pública (?captura=TOKEN): la página corre sin login y solo
// muestra la tabla de personas del pedido del token. Se resuelve una vez
// al cargar el módulo.
const CAPTURA_TOKEN = (() => {
  try { return new URLSearchParams(window.location.search).get("captura"); }
  catch { return null; }
})();

// Secciones secundarias — lazy (cargadas al primer acceso, no en el arranque)
const SeccionEstadisticas = lazy(() => import("./SeccionEstadisticas.jsx"));
const SeccionClientes     = lazy(() => import("./SeccionClientes.jsx"));
const SeccionCatalogo     = lazy(() => import("./SeccionCatalogo.jsx"));
const SeccionInventario   = lazy(() => import("./SeccionInventario.jsx"));

// Registro de abonos (decompilado a JSX legible)
// Usado por FormPedido, BordadoModal y CuelloModal.
import RegistroAbonos from "./RegistroAbonos.jsx";

// Lista de prendas por persona (uniformes) — decompilado a JSX.
// El módulo también exporta TablaPersonasInternas (dead code histórico
// nunca referenciado desde call-sites), por simetría con el original.
import { ListaPrendas, agruparPrendas } from "./ListaPrendas.jsx";

// Selector de tallas estándar + chips de resumen (decompilados a JSX)
import { SelectorTallas, TallasChips } from "./SelectorTallas.jsx";

// Buscador de pedidos de confección (para vincular desde Bordados/Cuellos)
import BuscadorConfRef from "./BuscadorConfRef.jsx";

// Carrusel de próximas entregas (decompilado a JSX)

// Tarjeta de pedido (decompilada a JSX)
import CardPedido from "./CardPedido.jsx";

import EstimadorPrecio from "./EstimadorPrecio.jsx"; // eager — siempre montado con prop `open`
const ModalAsistenteIA      = lazy(() => import("./ModalAsistenteIA.jsx"));
const SeccionCotizaciones   = lazy(() => import("./SeccionCotizaciones.jsx"));
const ModalVersionesPedido  = lazy(() => import("./ModalVersionesPedido.jsx"));
const ModalEnviarCotizacion = lazy(() => import("./ModalEnviarCotizacion.jsx"));
const SeccionCalendario     = lazy(() => import("./SeccionCalendario.jsx"));
const SeccionConfig         = lazy(() => import("./SeccionConfig.jsx"));
import { leerConfigTotal } from "./lib/config.js";
import QRCode from "qrcode";

// Formulario de pedido (decompilado a JSX)
import FormPedido from "./FormPedido.jsx";

// Catálogo de productos por defecto (fallback cuando la BD está vacía)
import { CATALOGO_BASE } from "./lib/catalogoBase.js";

// Hook compartido: debounce de callbacks
import { useDebouncedCallback } from "./lib/hooks.js";

const SeccionBordados = lazy(() => import("./SeccionBordados.jsx"));
const SeccionCuellos  = lazy(() => import("./SeccionCuellos.jsx"));
const SeccionImpresos = lazy(() => import("./SeccionImpresos.jsx"));

// Indicador offline + prompt de nueva versión (PWA)
import ConexionStatus from "./ConexionStatus.jsx";

// Banner "Instalar como app" (PWA — Android/Chrome + iOS Safari)
import InstallPrompt from "./InstallPrompt.jsx";
import RecordatorioInicio from "./RecordatorioInicio.jsx";

// ErrorBoundary — pantalla de fallback si React revienta
import ErrorBoundary from "./ErrorBoundary.jsx";

// Barra inferior (mobile) — extraída del App
import BottomNav from "./BottomNav.jsx";

// Bottom-sheet "Más" (items que no entran en la barra inferior)
import MasOpenSheet from "./MasOpenSheet.jsx";

// Sidebar desktop (oculto en mobile via CSS)
import SidebarDesktop from "./SidebarDesktop.jsx";

// Topbar mobile (oculta en desktop via CSS)
import TopbarMobile from "./TopbarMobile.jsx";

// Modal "pedido vencido — ¿fue entregado?"
import ModalArchivar from "./ModalArchivar.jsx";
import { debePreguntarPago, preguntarPago } from "./lib/entrega.js";

// Modal "¿actualizar medidas del cliente?"
import ModalActMedidas from "./ModalActMedidas.jsx";

// Lightbox de imágenes (fullscreen + swipe + thumbnails)
import VisorImagenes from "./VisorImagenes.jsx";

// Modal "fotos no subidas" (después de guardar un pedido con uploads fallidos)
import ModalErrorFotos from "./ModalErrorFotos.jsx";

// Modal "¿eliminar pedido?" (confirm para soft-delete desde admin)
import ModalConfirmarBorrar from "./ModalConfirmarBorrar.jsx";

// Modal de detalle de un pedido (vista "ver pedido")
import DetallePedidoModal from "./DetallePedidoModal.jsx";
import { leerItems, leerAsignaciones } from "./lib/inventario.js";
import { leerRecetas } from "./lib/recetas.js";
import { leerCostos } from "./lib/costosBase.js";

// Sección "Pedidos" (toolbar + tabs + vencidos + próximas + tabla/cards)
import SeccionPedidos from "./SeccionPedidos.jsx";

// Items de navegación (admin vs operario) compartidos por sidebar + bottom + sheet
import { getNavItems } from "./lib/navItems.js";

// Modal genérico — usado en muchos sitios de main.js
import { Modal } from "./lib/Modal.jsx";

// Helpers UI compartidos (decompilados a JSX legible)
import {
  Toaster,
  ConfirmDialog,
  Check,
  UploaderImagenes,
  BarraProgreso,
  Chips,
  FechasRapidas,
  SeccionOpcional,
  BannerMedidas,
  WABtn,
} from "./lib/ui.jsx";

// Texto y portapapeles para WhatsApp (extraído de main.js)
import { copiarWA } from "./lib/whatsapp.js";
import { htmlComparativoCotizaciones } from "./lib/comparativo.js";
import { useRealtime } from "./lib/useRealtime.js";
import { useCargarDatos } from "./lib/useCargarDatos.js";

// Cliente liviano de Supabase Storage (fetch directo, sin deps).
import { subirFotoSupabase, subirArchivoSupabase } from "./supabaseStorage.js";

// Bus de notificaciones (toast + confirm) accesible desde cualquier módulo.
import {
  pushToast,
  pushUndo,
  pushConfirm,
  _subscribeToasts,
  _getToasts,
  _subscribeConfirm,
  _getConfirm,
  _clearConfirm,
  buzz,
} from "./lib/feedback.js";

// Backend de datos: Postgres vía PostgREST (Supabase).
// Las funciones se exportan con los nombres viejos (gsLeer, gsGuardar, ...)
// para no tocar las ~50 call-sites en main.js. Cambio en cero líneas posteriores.
import {
  dbLeer            as gsLeer,
  dbGuardar         as gsGuardar,
  dbParche,
  dbCrear           as gsCrear,
  dbBorrar          as gsBorrar,
  dbRestaurar       as gsRestaurar,
  dbBordLeer        as gsBordLeer,
  dbBordGuardar     as gsBordGuardar,
  dbBordCrear       as gsBordCrear,
  dbBordBorrar      as gsBordBorrar,
  dbCuelLeer        as gsCuelLeer,
  dbCuelGuardar     as gsCuelGuardar,
  dbCuelCrear       as gsCuelCrear,
  dbCuelBorrar      as gsCuelBorrar,
  dbClientesLeer    as gsClientesLeer,
  dbClientesGuardar as gsClientesGuardar,
  dbClientesCrear   as gsClientesCrear,
  dbClientesBorrar  as gsClientesBorrar,
  dbCatalogoLeer,
  dbCatalogoGuardar,
} from "./lib/db.js";

// Constantes de dominio (estados, opciones, tallas, medidas)
import {
  TALLER,
  ANTHROPIC_KEY,
  ESTATUS,
  EC,
  BORD_E,
  BORD_EC,
  SOPORTES_BORD,
  POSICIONES_BORD,
  DISENO_EST,
  CUEL_E,
  CUEL_EC,
  TIPOS_CUELLO,
  MATS_CUELLO,
  CALS_CUELLO,
  TALLAS_CUELLO,
  TIPO_DOC,
  COLABORADORAS,
  TALLAS_A,
  TALLAS_N,
  TALLAS_NUM,
  MEDIDAS_DEF,
} from "./lib/constants.js";

// Helpers de dominio (formato, plantilla de pedido)
import {
  medInit,
  hoy,
  sumarAbonos,
  dinero,
  saldoPedido,
  totalPedido,
  fmt$,
  tallasTexto,
  tallasItemsTexto,
  resumenTallas,
  itemsResumen,
  PEDIDO_BASE,
} from "./lib/dominio.js";
import { diasPara, fechaCorta } from "./lib/fechas.js";
import { EMPRESA } from "./lib/empresa.js";
import { nombrePDF } from "./lib/pdfNombre.js";
import { guardarSnapshot as guardarSnapshotEdicion } from "./lib/edicionReciente.js";
import { imprimirHojaTaller } from "./lib/documentosProducto.js";
import {
  tablaPorPersonaHTML,
  imprimirPedido,
  nuevaVentanaImpresion,
  imprimirCotizacion,
  imprimirRecibo,
  imprimirProduccion,
  imprimirEntrega,
  exportarExcelMes,
  exportarPedidoPDF,
} from "./lib/imprimir.js";

// Helpers de imágenes
import {
  imgSrc,
  driveViewUrl,
  driveDownloadUrl,
  extractDriveId,
  comprimirImagen,
} from "./lib/imagenes.js";

// Cache local de imágenes en IndexedDB
import { idbGuardar, idbLeerTodas, idbBorrar } from "./lib/idb.js";
import { guardarSeguro, vaciarCola } from "./lib/colaGuardado.js";
import { createRoot } from "react-dom/client";
import { installGlobalErrorHandlers } from "./lib/reportError.js";
import { aplicarTema, getTema } from "./lib/tema.js";
import { importarExcelPedido } from "./lib/importarExcel.js";

// Modo nocturno: reafirmar el tema en el DOM al arrancar. El script inline de
// index.html ya puso la clase antes del primer render (anti-parpadeo); esto
// deja el meta theme-color consistente y centraliza la lógica en tema.js.
aplicarTema(getTema());

// Captura errores async (handlers, fetches sin await, throws en timers,
// promesas rechazadas) que no llegan al ErrorBoundary. Hay que instalarlo
// antes de montar React para no perder los que ocurran durante el primer
// render.
installGlobalErrorHandlers();

// tablaPorPersonaHTML, imprimirPedido, nuevaVentanaImpresion,
// imprimirCotizacion, imprimirRecibo, imprimirProduccion,
// exportarExcelMes, exportarPedidoPDF
// → extraídas a src/lib/imprimir.js (importadas arriba).

async function gsCatalogoLeer() {
  const rows = await dbCatalogoLeer();
  return rows && rows.length > 0 ? rows : CATALOGO_BASE;
}
const gsCatalogoGuardar = dbCatalogoGuardar;
function App() {
  const [rol, setRol] = useState(null);
  const [sesionUser, setSesionUser] = useState(null); // { email, nombre, rol, modulos }
  // Candado biométrico: si hay sesión guardada Y huella activada, el rol
  // recuperado queda retenido acá hasta que el sensor verifique.
  const [huellaLock, setHuellaLock] = useState(null); // { rol, nombre }
  const [seccion, setSec] = useState("pedidos");
  const [modoProduccion, setModoProduccion] = useState(false);
  // Hay sesión guardada pero no hubo señal para comprobar al usuario al abrir.
  const [sinConexionInicio, setSinConexionInicio] = useState(false);
  // Mientras se comprueba la sesión guardada se dice «Entrando…» en vez de
  // enseñar un momento la pantalla de entrada.
  const [comprobando, setComprobando] = useState(() => {
    try {
      return !!localStorage.getItem("TALLER_AUTH_SESION") || window.location.hash.includes("access_token=");
    } catch { return false; }
  });

  // Al cargar: recuperar sesion previa de localStorage. Si el rol es
  // admin, entra directo. Si es operario, mostramos PantallaLogin paso
  // "modulo" (solo si tiene varios) — para simplificar, si tiene 1
  // modulo en su whitelist entra a ese. Si no, vuelve a login.
  useEffect(() => {
    if (CAPTURA_TOKEN) return; // página pública: sin restauración de sesión
    let cancelado = false;
    // Con señal muy mala la pregunta puede no volver nunca: a los 10 segundos se
    // enseña la entrada con el aviso de «Reintentar».
    const tope = setTimeout(() => { setSinConexionInicio(true); setComprobando(false); }, 10000);
    (async () => {
      const { recogerSesionDesdeURL, sesionActualConRefresh, cerrarSesion } = await import("./lib/auth.js");
      const { consultarUsuarioPorEmail } = await import("./lib/usuarios.js");
      const { recordarUsuarioValidado, usuarioValidadoReciente } = await import("./lib/sesionLocal.js");
      let s = await recogerSesionDesdeURL();
      if (!s) s = await sesionActualConRefresh();
      if (!s?.user?.email || cancelado) return;
      // Re-validar contra whitelist en cada arranque (admin pudo
      // desactivar al usuario después del último login).
      const consulta = await consultarUsuarioPorEmail(s.user.email);
      if (cancelado) return;
      let wl;
      if (consulta.ok) {
        wl = consulta.usuario;
        // El servidor contestó y la persona ya no está autorizada: se cierra.
        if (!wl || !wl.activo) {
          await cerrarSesion();
          return;
        }
        recordarUsuarioValidado({ email: s.user.email, rol: wl.rol, nombre: wl.nombre, modulos: wl.modulos });
      } else {
        // No se pudo preguntar (sin señal). NO se cierra la sesión — antes sí,
        // y abrir la app sin señal obligaba a pedir otro código por correo.
        // Se entra con lo último que el servidor confirmó, si es reciente.
        wl = usuarioValidadoReciente(s.user.email);
        if (!wl) {
          setSinConexionInicio(true);
          return;
        }
      }
      const u = { ...s.user, rol: wl.rol, nombre: wl.nombre, modulos: wl.modulos };
      setSesionUser(u);
      let rolFinal;
      if (u.rol === "admin") {
        rolFinal = "admin";
      } else {
        const mods = Array.isArray(u.modulos) && u.modulos.length > 0
          ? u.modulos : ["pedidos", "bordados", "cuellos"];
        // si tiene varios, entramos al primer modulo permitido por
        // default (PantallaLogin no detecta sesion previa).
        rolFinal = "operario_" + mods[0];
      }
      // El candado biométrico solo aparece si venció el período de
      // gracia (12 h desde el último desbloqueo) — no en cada abierta.
      if (necesitaDesbloqueo()) setHuellaLock({ rol: rolFinal, nombre: wl.nombre });
      else setRol(rolFinal);
    })()
      .catch(e => console.warn("restaurar sesión:", e?.message || e))
      .finally(() => { clearTimeout(tope); setComprobando(false); });
    return () => { cancelado = true; clearTimeout(tope); };
  }, []);
  const [pedidos, setPedidos] = useState(() => {
    try {
      const d = localStorage.getItem("imis_pedidos");
      return d ? JSON.parse(d) : [];
    } catch {
      return [];
    }
  });
  const [nextId, setNextId] = useState(() => {
    try {
      const d = localStorage.getItem("imis_pedidos");
      const l = d ? JSON.parse(d) : [];
      return l.length ? Math.max(...l.map(p => Number(p.id) || 0)) + 1 : 1;
    } catch {
      return 1;
    }
  });
  const [inventario, setInventario] = useState([]);
  const [asignaciones, setAsignaciones] = useState([]);
  const [recetas, setRecetas] = useState([]);
  const [costosBase, setCostosBase] = useState([]);
  const [modal, setModal] = useState(null);
  const [detalle, setDet] = useState(null);
  const [confirmar, setConf] = useState(null);
  const [busqueda, setBusq] = useState("");
  const [filtro, setFiltro] = useState(FILTRO_INICIAL);
  const [sync, setSync] = useState("idle");
  // Último pedido cuyo guardado al servidor falló (quedó solo local). Se usa
  // para el banner de "sin sincronizar" y para reintentar el push SIN pisar
  // el cambio local con un refresh desde el servidor.
  const [pendienteSync, setPendienteSync] = useState(null);
  // La ✕ del modal del formulario llama a su "cancelar" (pregunta si hay
  // cambios y limpia el borrador) en vez de cerrar a secas.
  const cancelarFormRef = useRef(null);
  // Lo que no llegó al servidor (cola en localStorage) se reintenta al
  // arrancar y cada vez que vuelve la red. Confección usa la misma cola que
  // bordados y cuellos desde el 18-sep-2026.
  useEffect(() => {
    const reintentar = () => vaciarCola({ taller_pedidos: gsGuardar, taller_bordados: gsBordGuardar, taller_cuellos: gsCuelGuardar });
    reintentar();
    window.addEventListener("online", reintentar);
    return () => window.removeEventListener("online", reintentar);
  }, []);
  const [progreso, setProgreso] = useState(null);
  const [errorFotos, setErrorFotos] = useState([]);
  const [visor, setVisor] = useState(null); // {imgs:[], idx:0}
  // Semilla de duplicación: el FormPedido la usa como `initial` cuando
  // modal === "nuevo". Permite "Duplicar pedido" con flow correcto
  // (esNuevo = true, nextId avanza, state local se actualiza).
  const [seedDuplicar, setSeedDuplicar] = useState(null);
  // La clave del formulario al duplicar tiene que ser la misma mientras el
  // formulario esté abierto. Antes llevaba Date.now() suelto: cada vez que la
  // app se redibujaba (un guardado desde otro aparato, el aviso "guardando")
  // el formulario se armaba de nuevo y se perdía lo que se estaba escribiendo.
  const seedKey = useMemo(() => "seed-" + Date.now(), [seedDuplicar]);
  const [modalIA, setModalIA] = useState(false);
  const [modalEstimador, setModalEstimador] = useState(false);
  // Cuando abrimos el estimador con una cotización existente para
  // ajustar parámetros y recalcular precios.
  const [cotizacionEnEstimador, setCotizacionEnEstimador] = useState(null);
  // Modal de versiones independiente (se abre desde SeccionCotizaciones)
  const [pedidoVerVersiones, setPedidoVerVersiones] = useState(null);
  const [cotEnviarEmail, setCotEnviarEmail] = useState(null);
  // Config global del taller (firma, sello, etc.) cargada al iniciar.
  // Vive como global accesible desde imprimirCotizacion / imprimirRecibo.
  const [cargaConfigTick, setCargaConfigTick] = useState(0);
  useEffect(() => {
    leerConfigTotal().then(c => {
      if (typeof window !== "undefined") window.__TALLER_CONFIG__ = c || {};
    });
  }, [cargaConfigTick]);
  const [modalArchivar, setModalArchivar] = useState(null);
  const [modalActMedidas, setModalActMedidas] = useState(null);
  const [masOpen, setMasOpen] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [pullDist, setPullDist] = useState(0);
  const pullStartRef = useRef(null);
  function refrescar() {
    if (refrescando) return;
    setRefrescando(true);
    pushToast("Actualizando datos...", "info", 1000);
    setTimeout(() => window.location.reload(), 250);
  }
  function onMainTouchStart(e) {
    const main = e.currentTarget;
    if (main.scrollTop > 5) {
      pullStartRef.current = null;
      return;
    }
    pullStartRef.current = e.touches[0].clientY;
  }
  function onMainTouchMove(e) {
    if (pullStartRef.current === null) return;
    const delta = e.touches[0].clientY - pullStartRef.current;
    if (delta > 0) {
      setPullDist(Math.min(delta * 0.5, 80));
    }
  }
  function onMainTouchEnd() {
    if (pullStartRef.current === null) return;
    pullStartRef.current = null;
    if (pullDist > 60) {
      refrescar();
    }
    setPullDist(0);
  }
  const [clientes, setClientes] = useState([]);
  const [catalogo, setCatalogo] = useState(CATALOGO_BASE);
  const [bordados, setBordados] = useState(() => {
    try {
      const d = localStorage.getItem("imis_bordados");
      return d ? JSON.parse(d) : [];
    } catch {
      return [];
    }
  });
  const [nextBordId, setNextBordId] = useState(() => {
    try {
      const d = localStorage.getItem("imis_bordados");
      const l = d ? JSON.parse(d) : [];
      return l.length ? Math.max(...l.map(b => Number(b.id) || 0)) + 1 : 1;
    } catch {
      return 1;
    }
  });
  const [cuellos, setCuellos] = useState(() => {
    try {
      const d = localStorage.getItem("imis_cuellos");
      return d ? JSON.parse(d) : [];
    } catch {
      return [];
    }
  });
  const [nextCuelId, setNextCuelId] = useState(() => {
    try {
      const d = localStorage.getItem("imis_cuellos");
      const l = d ? JSON.parse(d) : [];
      return l.length ? Math.max(...l.map(c => Number(c.id) || 0)) + 1 : 1;
    } catch {
      return 1;
    }
  });
  useEffect(() => {
    try {
      const sinData = pedidos.map(p => ({
        ...p,
        imagenes: (p.imagenes || []).map(img => ({
          nombre: img.nombre,
          tipo: img.tipo,
          driveUrl: img.driveUrl || null,
          driveId: img.driveId || null,
          supabaseUrl: img.supabaseUrl || null,
          supabasePath: img.supabasePath || null
        }))
      }));
      localStorage.setItem("imis_pedidos", JSON.stringify(sinData));
    } catch {}
  }, [pedidos]);
  useEffect(() => {
    try {
      localStorage.setItem("imis_bordados", JSON.stringify(bordados));
    } catch {}
  }, [bordados]);
  useEffect(() => {
    try {
      localStorage.setItem("imis_cuellos", JSON.stringify(cuellos));
    } catch {}
  }, [cuellos]);
  const rolBase = (rol || "").startsWith("operario_") ? "operario" : rol;
  const esAdmin = rolBase === "admin";
  // Carga inicial de todos los datos. Lógica extraída a useCargarDatos.js.
  useCargarDatos(rolBase, rol, { setPedidos, setNextId, setBordados, setNextBordId, setCuellos, setNextCuelId, setClientes, setCatalogo, setSync, setSec });

  // Botón atrás del celular: cierra la ventana de arriba; si no hay ninguna,
  // vuelve a la pantalla de inicio. Recién ahí sale de la app.
  const seccionInicio = (rol || "").startsWith("operario_") ? rol.slice(9) : "pedidos";
  useAtras(!!rol && seccion !== seccionInicio, () => setSec(seccionInicio));
  useAtras(masOpen, () => setMasOpen(false));
  useAtras(!!detalle, () => setDet(null));
  useAtras(!!modal, () => (cancelarFormRef.current ? cancelarFormRef.current() : setModal(null)));
  useAtras(!!visor, () => setVisor(null));
  useAtras(modalIA, () => setModalIA(false));
  useAtras(modalEstimador, () => { setModalEstimador(false); setCotizacionEnEstimador(null); });
  useAtras(!!pedidoVerVersiones, () => setPedidoVerVersiones(null));
  useAtras(!!cotEnviarEmail, () => setCotEnviarEmail(null));
  useAtras(!!modalArchivar, () => setModalArchivar(null));
  useAtras(!!modalActMedidas, () => setModalActMedidas(null));
  useAtras(!!confirmar, () => setConf(null));

  // Realtime: cuando otro dispositivo cambia algo en Postgres, refrescamos
  // sólo la tabla afectada. Lógica extraída a useRealtime.js.
  useRealtime(rolBase, { setPedidos, setBordados, setCuellos, setClientes, setCatalogo });

  // El costo de un pedido sale de inventario + asignaciones, y hasta hoy esas
  // dos solo se cargaban al ABRIR la pestana Inventario: si no entrabas ahi,
  // la fila del pedido salia sin costo. Se cargan al arrancar. Solo para
  // admin, que es el unico que ve costos.
  useEffect(() => {
    if (!esAdmin) return;
    let vivo = true;
    Promise.all([leerItems(), leerAsignaciones(), leerRecetas(), leerCostos()])
      .then(([its, asigs, recs, cbs]) => {
        if (!vivo) return;
        setInventario(its);
        setAsignaciones(asigs);
        setRecetas(recs);
        setCostosBase(Array.isArray(cbs) ? cbs : []);
      })
      .catch(() => {});   // sin costos la app sigue sirviendo; no vale tumbarla
    return () => { vivo = false; };
  }, [esAdmin]);
  async function guardarPedido(form, _esNuevo) {
    // Es nuevo si: invocado explícitamente con _esNuevo=true, o el modal
    // dice "nuevo", o el modal es un borrador (objeto sin id, ej. desde
    // el estimador cuando inicia una cotización).
    const esNuevo = _esNuevo !== undefined
      ? _esNuevo
      : (modal === "nuevo" || (modal && typeof modal === "object" && !modal.id));
    const idPedido = esNuevo ? nextId : (modal || {}).id || form.id;
    // Si NO es nuevo y el modal es el pedido completo previo, guardamos
    // snapshot del estado anterior en localStorage para 'deshacer' por 1h.
    // El historial completo en BD igual va por el trigger.
    if (!esNuevo && modal && typeof modal === "object" && modal.id) {
      try { guardarSnapshotEdicion(modal); } catch {}
    }
    // Campos que se cambian desde OTRAS vistas mientras el formulario está
    // abierto (estatus desde la tarjeta, costurera y emisor desde el
    // detalle, personas desde el link de captura). Si el formulario no los
    // tocó, se toma el valor vivo en vez del que cargó al abrir: antes
    // guardar el formulario revertía esos cambios en silencio.
    const vivo = !esNuevo ? pedidos.find(p => p.id === idPedido) : null;
    const respetarVivos = {};
    if (vivo && modal && typeof modal === "object") {
      for (const k of ["estatus", "costurera", "emisor", "capturaToken", "personas", "abonos"]) {
        const sinTocar = JSON.stringify(form[k] ?? null) === JSON.stringify(modal[k] ?? null);
        if (sinTocar && k in vivo) respetarVivos[k] = vivo[k];
      }
    }
    const baseP = esNuevo ? {
      ...form,
      id: idPedido,
      fecha: hoy()
    } : {
      ...(modal || {}),
      ...form,
      ...respetarVivos,
      id: idPedido
    };
    setModal(null);
    setSync("guardando");
    const pendientes = (baseP.imagenes || []).filter(i => i.data && !i.driveUrl && !i.supabaseUrl);
    let imagenesFinales = [...(baseP.imagenes || [])];
    const erroresSubida = [];
    if (pendientes.length > 0) {
      setProgreso({
        actual: 0,
        total: pendientes.length,
        errores: 0
      });
      let completadas = 0;
      imagenesFinales = await Promise.all((baseP.imagenes || []).map(async img => {
        if (!img.data || img.driveUrl || img.supabaseUrl) return img;
        const res = await subirFotoSupabase(img.data, img.nombre, "confeccion", baseP.cliente);
        let imgResult = img;
        if (res.ok) {
          imgResult = {
            ...img,
            supabaseUrl: res.url,
            supabasePath: res.path
          };
        } else {
          erroresSubida.push({
            nombre: img.nombre || "foto",
            err: res.err
          });
        }
        completadas++;
        setProgreso({
          actual: completadas,
          total: pendientes.length,
          errores: erroresSubida.length
        });
        return imgResult;
      }));
      setProgreso(null);
    }
    const p = {
      ...baseP,
      imagenes: imagenesFinales
    };
    if (esNuevo) {
      setPedidos(prev => [...prev, p]);
      // nextId definitivo se fija abajo, con el id que confirme el servidor.
      setNextId(n => Math.max(n, p.id + 1));
    } else {
      setPedidos(prev => prev.map(x => x.id === p.id ? p : x));
    }
    upsertClienteLocal(p.cliente, {
      telefono: p.telefono,
      tipo: p.tipoCliente,
      contacto: p.nombreContacto,
      nit: p.nit,
      nrc: p.nrc,
      razonSocial: p.razonSocial,
      dirFiscal: p.dirFiscal
    });
    // Base única de clientes fiscales (compartida con Tlacuilo y contabilidad).
    if (p.nit) {
      guardarClienteFiscal({
        nit: p.nit, nrc: p.nrc, razonSocial: p.razonSocial, nombreComercial: p.cliente,
        dirFiscal: p.dirFiscal, telefono: p.telefono, correo: p.correo,
      }).catch(() => {});
    }
    const tieneMedsNuevas = p.medidas && Object.values(p.medidas).some(v => v);
    if (tieneMedsNuevas) {
      const cliIdx = clientes.findIndex(cl => cl.nombre.toLowerCase() === p.cliente.toLowerCase());
      if (cliIdx >= 0) {
        const cliActual = clientes[cliIdx];
        const medsCli = cliActual.medidas || {};
        const hayDiferencia = Object.entries(p.medidas).some(([k, v]) => v && medsCli[k] !== v);
        if (hayDiferencia) {
          setModalActMedidas({
            pedido: p,
            cliente: cliActual
          });
        }
      }
    }
    try {
      if (esNuevo) {
        // Insert puro: si otro dispositivo ya usó este número, gsCrear busca
        // el siguiente libre en vez de reemplazar el pedido ajeno. Por eso el
        // id definitivo lo dice el servidor, no nosotros.
        const idReal = await gsCrear(p);
        if (idReal !== p.id) {
          const idViejo = p.id;
          p.id = idReal;
          setPedidos(prev => prev.map(x => x.id === idViejo ? { ...x, id: idReal } : x));
          pushToast(`Otro dispositivo estaba usando el N°${idViejo}; este quedó como N°${idReal}`, "info", 5000);
        }
        setNextId(n => Math.max(n, idReal + 1));
        await idbGuardar(p.id, p.imagenes);
      } else {
        // guardarSeguro encola si no hay red y avisa; se reintenta solo.
        const [okRemoto] = await Promise.all([
          guardarSeguro({ tabla: "taller_pedidos", obj: p, guardar: gsGuardar, que: "el pedido" }),
          idbGuardar(p.id, p.imagenes),
        ]);
        if (!okRemoto) { setSync("error"); setPendienteSync(p); return; }
      }
      if (erroresSubida.length > 0) {
        setSync("error_fotos");
        setErrorFotos(erroresSubida);
        pushToast("Pedido guardado, pero " + erroresSubida.length + " foto" + (erroresSubida.length === 1 ? "" : "s") + " no se subieron", "error", 5000);
      } else {
        setSync("ok");
        setPendienteSync(null);
        pushToast("Pedido " + (esNuevo ? "creado" : "actualizado") + " ✓", "success");
      }
    } catch (err) {
      setSync("error");
      setPendienteSync(p);
      const msg = err && err.name === "AbortError" ? "El servidor no responde. El pedido quedó guardado en este aparato y se sube solo cuando vuelva la señal." : "No se pudo guardar. Revise la conexión.";
      pushToast(msg, "error", 5000);
    }
  }

  // Reintenta empujar al servidor el pedido que quedó local (sin pedir datos
  // al servidor, para no pisar el cambio local). Usado por el banner.
  async function reintentarSync() {
    if (!pendienteSync) return;
    setSync("guardando");
    try {
      await gsGuardar(pendienteSync);
      setSync("ok");
      setPendienteSync(null);
      pushToast("Sincronizado ✓", "success");
    } catch (err) {
      setSync("error");
      pushToast("Sigue sin conexión. Reintente en un momento.", "error", 4000);
    }
  }
  function upsertClienteLocal(nombre, extra = {}) {
    if (!nombre || !nombre.trim()) return;
    const key = nombre.trim().toLowerCase();
    setClientes(prev => {
      const idx = prev.findIndex(c => c.nombre.toLowerCase() === key);
      if (idx >= 0) {
        const ex = {
          ...prev[idx]
        };
        if (!ex.telefono && extra.telefono) ex.telefono = extra.telefono;
        if (!ex.tipo && extra.tipo) ex.tipo = extra.tipo;
        if (!ex.contacto && extra.contacto) ex.contacto = extra.contacto;
        if (!ex.nit && extra.nit) ex.nit = extra.nit;
        if (!ex.nrc && extra.nrc) ex.nrc = extra.nrc;
        if (!ex.razonSocial && extra.razonSocial) ex.razonSocial = extra.razonSocial;
        if (!ex.dirFiscal && extra.dirFiscal) ex.dirFiscal = extra.dirFiscal;
        gsClientesGuardar(ex);
        const nuevos = [...prev];
        nuevos[idx] = ex;
        return nuevos;
      } else {
        // El id definitivo lo decide el servidor: gsClientesCrear reintenta si
        // el que calculamos acá ya lo tomó otro aparato. Con el upsert de
        // antes, ese choque pisaba al cliente que ya tenía ese id.
        const nuevo = {
          id: prev.length ? Math.max(...prev.map(c => c.id || 0)) + 1 : 1,
          nombre: nombre.trim(),
          fecha: hoy(),
          ...extra
        };
        gsClientesCrear(nuevo)
          .then(idReal => {
            if (idReal !== nuevo.id)
              setClientes(cs => cs.map(c => c.id === nuevo.id && c.nombre === nuevo.nombre ? { ...c, id: idReal } : c));
          })
          .catch(e => {
            console.error("upsertClienteLocal:", e);
            pushToast(`No pude guardar el cliente "${nuevo.nombre}"`, "error");
          });
        return [...prev, nuevo];
      }
    });
  }
  async function cambiarEstatus(id, est) {
    const anterior = pedidos.find(p => p.id === id);
    if (!anterior || anterior.estatus === est) return;
    // Entregado y Cancelado sacan el pedido de la lista: un roce en el
    // select del celular no debe hacerlo sin preguntar. Vale para la
    // tarjeta, la fila y el detalle, que pasan todos por acá.
    // Si se entrega con saldo, la pregunta es otra: si ya pagaron (y sirve de
    // confirmación a la vez, para no preguntar dos cosas seguidas).
    let pago = {};
    if (debePreguntarPago(anterior, anterior.estatus, est, esAdmin)) {
      pago = await preguntarPago(anterior);
      if (!pago) return;
    } else if (est === "Entregado" || est === "Cancelado") {
      const ok = await pushConfirm({
        titulo: `Marcar como ${est}`,
        msg: `¿Marcar el pedido de ${anterior.cliente || "este cliente"} como "${est}"?`,
        okLabel: `Sí, ${est.toLowerCase()}`,
      });
      if (!ok) { setPedidos(prev => [...prev]); return; }
    }
    const cambios = { estatus: est, ...pago };
    const previos = { estatus: anterior.estatus, ...(pago.abonos ? { abonos: anterior.abonos || [], anticipo: anterior.anticipo ?? "" } : {}) };
    // La lista y el detalle abierto cambian juntos.
    const aplicar = c => {
      setPedidos(prev => prev.map(p => p.id === id ? { ...p, ...c } : p));
      setDet(d => (d && d.id === id ? { ...d, ...c } : d));
    };
    aplicar(cambios);
    // Solo las columnas tocadas: no pisa lo que otro haya cambiado en la fila.
    const ok = await dbParche(id, cambios);
    if (!ok) { aplicar(previos); return; }
    const conPago = pago.abonos ? ` y se anotó el pago de ${dinero(saldoPedido(anterior))}` : "";
    pushUndo(`N.º ${String(id).padStart(4, "0")} pasó a «${est}»${conPago}`, async () => {
      aplicar(previos);
      await dbParche(id, previos);
    });
  }
  async function eliminar(id) {
    const anterior = pedidos.find(p => p.id === id);
    setPedidos(p => p.filter(x => x.id !== id));
    setConf(null);
    // Si el servidor no lo mandó a la papelera, el pedido vuelve a la lista:
    // antes desaparecía de la pantalla y reaparecía al recargar.
    const borrado = await gsBorrar(id).catch(() => false);
    if (!borrado) {
      if (anterior) setPedidos(prev => [...prev.filter(x => x.id !== id), anterior]);
      return;
    }
    idbBorrar(id).catch(() => {});
    const nombre = anterior?.cliente ? `pedido de ${anterior.cliente}` : "pedido";
    pushUndo(`🗑️ ${nombre} eliminado`, async () => {
      try {
        await gsRestaurar(id);
        if (anterior) setPedidos(prev => [...prev.filter(x => x.id !== id), anterior]);
      } catch (e) {
        pushToast("No pude restaurar el pedido", "error");
      }
    });
  }
  // Una sola definición de "vencido" (lib/listaPedidos.js): pasó la fecha
  // prometida y el pedido sigue en el taller. La usan la lista, los números y
  // el globito rojo del menú.
  const vencidosSinArchivar = useMemo(
    () => pedidos.filter(p => esPedidoFirme(p) && esVencido(p)),
    [pedidos]
  );
  async function archivarPedido(p, fechaEntregaReal) {
    // La fecha real de entrega va en su propio campo: la prometida se queda
    // para poder medir cumplimiento (antes se pisaba y se perdía).
    const fechaReal = fechaEntregaReal || hoy();
    let pago = {};
    if (debePreguntarPago(p, p.estatus, "Entregado", esAdmin)) {
      pago = await preguntarPago(p, { fecha: fechaReal });
      if (!pago) return;   // canceló: la ventana de entrega sigue abierta
    }
    const cambios = { estatus: "Entregado", fechaEntregaReal: fechaReal, ...pago };
    const actualizado = { ...p, ...cambios };
    setPedidos(prev => prev.map(x => x.id === p.id ? actualizado : x));
    setModalArchivar(null);
    const ok = await dbParche(p.id, cambios);
    if (!ok) {
      // No se guardó (dbParche ya avisó): la lista vuelve a como estaba, para
      // que no quede «Entregado» en pantalla sin estarlo de verdad.
      setPedidos(prev => prev.map(x => x.id === p.id ? { ...x, estatus: p.estatus, fechaEntregaReal: p.fechaEntregaReal ?? null, abonos: p.abonos, anticipo: p.anticipo } : x));
      return;
    }
    pushToast(`N.º ${String(p.id).padStart(4, "0")} quedó entregado el ${fechaCorta(fechaReal)}${pago.abonos ? ` y se anotó el pago de ${dinero(saldoPedido(p))}` : ""} ✓`, "success");
  }
  // Qué sale en la lista, en qué orden y cuántos hay en cada filtro: una sola
  // regla, probada, en lib/listaPedidos.js.
  const filtrados = useMemo(() => listarPedidos(pedidos, { filtro, busqueda }), [pedidos, busqueda, filtro]);
  const conteos = useMemo(() => contarPedidos(pedidos), [pedidos]);
  // Misma cuenta que la tarjeta y el detalle (saldoPedido): total menos lo
  // abonado. Antes acá se restaba solo el anticipo y el número no cuadraba
  // con lo que decía cada pedido.
  const porCobrar = useMemo(() => [...pedidos.filter(p => p.estatus !== "Cancelado" && p.estatus !== "Cotización" && !p.esCotizacion), ...bordados.filter(b => b.estatus !== "Cancelado"), ...cuellos.filter(c => c.estatus !== "Cancelado")].reduce((s, p) => s + saldoPedido(p), 0), [pedidos, bordados, cuellos]);
  const alertaCF = useMemo(() => pedidos.filter(p => p.tipoDocumento === "Crédito Fiscal (pendiente datos)").length, [pedidos]);
  const activos = useMemo(() => pedidos.filter(p => !p.esCotizacion && !["Entregado", "Cancelado"].includes(p.estatus)).length + bordados.filter(b => !["Entregado", "Cancelado"].includes(b.estatus)).length + cuellos.filter(c => !["Entregado", "Cancelado"].includes(c.estatus)).length, [pedidos, bordados, cuellos]);
  const matAgotados = useMemo(() => inventario.filter(m => m.categoria === "material" && m.cantidad - asignaciones.filter(a => a.materialId === m.id).reduce((s, a) => s + a.cantidad, 0) <= 0).length, [inventario, asignaciones]);
  const syncInfo = {
    idle: {
      c: "#aaa",
      t: ""
    },
    cargando: {
      c: "#9A5B00",
      t: "Cargando…"
    },
    guardando: {
      c: "#9A5B00",
      t: "Guardando…"
    },
    ok: {
      c: "#1B7F45",
      t: "Todo guardado ✓"
    },
    error: {
      c: "#C22B3A",
      t: "Sin conexión"
    },
    error_fotos: {
      c: "#9A5B00",
      t: "Fotos sin subir"
    }
  }[sync];
  if (CAPTURA_TOKEN) return (
    <>
      <PantallaCaptura token={CAPTURA_TOKEN} />
      <Toaster />
      <ConfirmDialog />
    </>
  );
  if (!rolBase && huellaLock) return (
    <>
      <PantallaHuella
        nombre={huellaLock.nombre}
        onOk={() => { setRol(huellaLock.rol); setHuellaLock(null); }}
        onUsarEmail={async () => {
          // Salida: cerrar la sesión guardada y volver a correo + contraseña.
          setHuellaLock(null);
          try {
            const { cerrarSesion } = await import("./lib/auth.js");
            await cerrarSesion();
          } catch {}
        }}
      />
      <Toaster />
      <ConfirmDialog />
    </>
  );
  if (!rolBase && comprobando) return <EntrandoEspera />;
  if (!rolBase) return (
    <>
      <PantallaLogin onLogin={setRol} sinConexion={sinConexionInicio} />
      <Toaster />
      <ConfirmDialog />
    </>
  );
  const NAV = (esAdmin && modoProduccion) ? getNavItems("operario", false) : getNavItems(rol, esAdmin);
  return (
    <div className="ti-app">
      {progreso && (
        <BarraProgreso
          actual={progreso.actual}
          total={progreso.total}
          errores={progreso.errores || 0}
        />
      )}
      <SidebarDesktop
        esAdmin={esAdmin}
        sync={sync}
        syncInfo={syncInfo}
        nav={NAV}
        seccion={seccion}
        setSec={setSec}
        matAgotados={matAgotados}
        activos={activos}
        porCobrar={porCobrar}
        alertaCF={alertaCF}
        refrescar={refrescar}
        refrescando={refrescando}
        setRol={setRol}
        modoProduccion={modoProduccion}
        setModoProduccion={setModoProduccion}
        onAbrirEstimador={() => setModalEstimador(true)}
        sesionEmail={sesionUser?.email}
        sesionUser={sesionUser}
        onCerrarSesion={async () => {
          const { cerrarSesion } = await import("./lib/auth.js");
          await cerrarSesion();
          setSesionUser(null);
          setRol(null);
        }}
      />
      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <TopbarMobile
          esAdmin={esAdmin}
          sync={sync}
          syncInfo={syncInfo}
          refrescar={refrescar}
          refrescando={refrescando}
          onAbrirEstimador={() => setModalEstimador(true)}
        />
        {sync === "error" && pendienteSync && (
          <div
            style={{
              margin: "8px 12px 0",
              padding: "10px 14px",
              borderRadius: 10,
              background: "#FDECEA",
              border: "1.5px solid #DC3545",
              color: "#922B21",
              fontSize: 13,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18 }}>⚠️</span>
            <span style={{ flex: 1, lineHeight: 1.35 }}>
              El pedido N°{String(pendienteSync.id).padStart(4, "0")} se guardó
              solo en este aparato: todavía no llegó al servidor. Revise la
              conexión.
            </span>
            <button
              onClick={reintentarSync}
              style={{
                padding: "7px 14px",
                borderRadius: 7,
                border: "none",
                background: "#DC3545",
                color: "#fff",
                fontWeight: 800,
                fontSize: 13,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              🔄 Reintentar
            </button>
          </div>
        )}
        <Suspense fallback={
          <div style={{ padding: "1.5rem 1rem" }}>
            {[1,2,3].map(i => (
              <div key={i} className="skeleton" style={{ borderRadius: 16, height: 140, marginBottom: 10 }} />
            ))}
          </div>
        }>
        {seccion === "estadisticas" && esAdmin && (
          <SeccionEstadisticas
            pedidos={pedidos}
            bordados={bordados}
            cuellos={cuellos}
            onExportarExcel={exportarExcelMes}
          />
        )}
        {seccion === "inventario" && (
          <SeccionInventario
            pedidos={pedidos}
            inventario={inventario}
            setInventario={setInventario}
            asignaciones={asignaciones}
            setAsignaciones={setAsignaciones}
            esAdmin={esAdmin}
          />
        )}
        {seccion === "bordados" && (
          <SeccionBordados
            bordados={bordados}
            setBordados={setBordados}
            nextBordId={nextBordId}
            setNextBordId={setNextBordId}
            pedidosConf={pedidos}
            esAdmin={esAdmin}
            clientes={clientes}
            upsertClienteLocal={upsertClienteLocal}
            exportarPedidoPDF={exportarPedidoPDF}
          />
        )}
        {seccion === "cuellos" && (
          <SeccionCuellos
            cuellos={cuellos}
            setCuellos={setCuellos}
            nextCuelId={nextCuelId}
            setNextCuelId={setNextCuelId}
            pedidosConf={pedidos}
            esAdmin={esAdmin}
            clientes={clientes}
            upsertClienteLocal={upsertClienteLocal}
            exportarPedidoPDF={exportarPedidoPDF}
          />
        )}
        {seccion === "impresos" && esAdmin && (
          <SeccionImpresos esAdmin={esAdmin} />
        )}
        {seccion === "catalogo" && (
          <SeccionCatalogo
            catalogo={catalogo}
            setCatalogo={setCatalogo}
            esAdmin={esAdmin}
          />
        )}
        {seccion === "clientes" && esAdmin && (
          <SeccionClientes
            clientes={clientes}
            setClientes={setClientes}
            pedidos={pedidos}
            bordados={bordados}
            cuellos={cuellos}
            esAdmin={esAdmin}
            onAbrirPedido={(p) => setDet(p)}
          />
        )}
        {seccion === "calendario" && (
          <SeccionCalendario
            pedidos={pedidos}
            bordados={bordados}
            cuellos={cuellos}
            onAbrirPedido={(p) => setDet(p)}
            onAbrirBordado={() => setSec("bordados")}
            onAbrirCuello={() => setSec("cuellos")}
          />
        )}
        {seccion === "config" && esAdmin && (
          <SeccionConfig onConfigCambia={() => setCargaConfigTick(t => t + 1)} />
        )}
        {seccion === "cotizaciones" && esAdmin && (
          <SeccionCotizaciones
            pedidos={pedidos}
            onImprimir={(c) => imprimirCotizacion(c)}
            onComparar={(cots) => {
              if (!cots || cots.length < 2) return;
              // Con título: sin él, el PDF guardado salía sin nombre.
              const cli = (cots[0] && cots[0].cliente) || "";
              const w = nuevaVentanaImpresion(`Comparativo${cli ? " — " + cli : ""}`);
              w.document.write(htmlComparativoCotizaciones(cots));
              w.document.close();
            }}
            onEditar={(c) => setModal(c)}
            onReabrirEstimador={(c) => {
              setCotizacionEnEstimador(c);
              setModalEstimador(true);
            }}
            onVerVersiones={(c) => setPedidoVerVersiones(c)}
            onEnviarEmail={(c) => setCotEnviarEmail(c)}
            onArchivar={async (c, archivar) => {
              // Cotización que no llegó a pedido: sale de la lista pero se
              // sigue consultando en el filtro 📦 Archivadas.
              // Solo las dos columnas (antes se reescribía la fila entera y se
              // decía "archivada" aunque el guardado hubiera fallado).
              const cambios = { archivada: archivar, archivadaEn: archivar ? new Date().toISOString() : null };
              const ok = await dbParche(c.id, cambios);
              if (!ok) return;
              setPedidos(prev => prev.map(p => p.id === c.id ? { ...p, ...cambios } : p));
              pushToast(archivar ? "📦 Cotización archivada" : "♻️ Cotización de vuelta en la lista", "success");
            }}
            onConvertirPedido={async (c) => {
              const ok = await pushConfirm({
                titulo: "Convertir a pedido",
                msg: `¿Convertir COT-${String(c.id).padStart(4, "0")} de ${c.cliente} a pedido firme? Pasará a producción con estatus Corte.`,
                okLabel: "Sí, convertir",
              });
              if (!ok) return;
              // Solo las dos columnas que cambian, y se espera la respuesta:
              // antes se reescribía la fila entera y se decía "convertida"
              // aunque el guardado hubiera fallado.
              const cambios = { esCotizacion: false, estatus: "Corte" };
              const guardado = await dbParche(c.id, cambios);
              if (!guardado) return;
              setPedidos(prev => prev.map(p => p.id === c.id ? { ...p, ...cambios } : p));
              // Si el cliente no está en la lista de clientes, se agrega (misma
              // función que usa el formulario: el número lo confirma el servidor,
              // así no se pisa a otro cliente).
              upsertClienteLocal(c.cliente, {
                telefono: c.telefono || "",
                tipo: c.tipoCliente || "persona",
                contacto: c.nombreContacto || "",
                nit: c.nit || "",
                nrc: c.nrc || "",
                razonSocial: c.razonSocial || "",
                dirFiscal: c.dirFiscal || "",
                notas: `Agregado al convertir COT-${String(c.id).padStart(4, "0")}`,
                medidas: c.medidas || {},
              });
              pushToast("Cotización convertida a pedido ✓", "success");
              setSec("pedidos");
            }}
            onEliminar={async (c) => {
              const ok = await pushConfirm({
                titulo: "Eliminar cotización",
                msg: `¿Eliminar COT-${String(c.id).padStart(4, "0")} de ${c.cliente}? Se puede recuperar desde Papelera.`,
                okLabel: "Eliminar",
                danger: true,
              });
              if (!ok) return;
              await eliminar(c.id);
            }}
          />
        )}
        {seccion === "papelera" && esAdmin && (
          <Suspense
            fallback={
              <div style={{ padding: 32, textAlign: "center", color: "#6F6A78" }}>
                ⏳ Cargando papelera...
              </div>
            }
          >
            <SeccionPapeleraLazy onRestaurado={refrescar} />
          </Suspense>
        )}
        </Suspense>
        {seccion === "pedidos" && (
          <SeccionPedidos
            pedidos={pedidos}
            filtrados={filtrados}
            conteos={conteos}
            busqueda={busqueda}
            setBusqueda={setBusq}
            filtro={filtro}
            setFiltro={setFiltro}
            sync={sync}
            onArchivarVencido={setModalArchivar}
            pullDist={pullDist}
            onMainTouchStart={onMainTouchStart}
            onMainTouchMove={onMainTouchMove}
            onMainTouchEnd={onMainTouchEnd}
            esAdmin={esAdmin}
            asignaciones={asignaciones}
            inventario={inventario}
            setDet={setDet}
            setModal={setModal}
            setSeedDuplicar={setSeedDuplicar}
            setConf={setConf}
            setVisor={setVisor}
            cambiarEstatus={cambiarEstatus}
            onImprimir={(p) => {
              // El taller (operario o modo producción) imprime la hoja por
              // talla — la buena, sin dinero. La hoja de producción vieja se
              // retiró de este camino: repetía la pregunta con peor formato y
              // hasta hace poco filtraba el abono por persona al operario.
              if (modoProduccion || !esAdmin) imprimirHojaTaller(p);
              else imprimirPedido(p, esAdmin, pedidos);
            }}
            nCotizaciones={pedidos.filter(p => p.esCotizacion && !p.archivada).length}
            onIrACotizaciones={esAdmin && !modoProduccion ? () => setSec("cotizaciones") : undefined}
          />
        )}
        <BottomNav
          nav={NAV}
          seccion={seccion}
          setSec={setSec}
          masOpen={masOpen}
          setMasOpen={setMasOpen}
          setRol={setRol}
          esAdmin={esAdmin}
          vencidosSinArchivar={vencidosSinArchivar}
          matAgotados={matAgotados}
        />
        {masOpen && (
          <MasOpenSheet
            nav={NAV}
            seccion={seccion}
            setSec={setSec}
            setMasOpen={setMasOpen}
            setRol={setRol}
            esAdmin={esAdmin}
            sesionEmail={sesionUser?.email}
            matAgotados={matAgotados}
            activos={activos}
            porCobrar={porCobrar}
          />
        )}
      </main>
      {modalArchivar && (
        <ModalArchivar
          pedido={modalArchivar}
          onConfirmarArchivar={(f) => archivarPedido(modalArchivar, f)}
          onCambiarAListo={() => {
            // Por el mismo camino que cualquier cambio de estatus: parche
            // parcial, aviso y Deshacer (antes iba directo y sin nada).
            setModalArchivar(null);
            cambiarEstatus(modalArchivar.id, "Listo");
          }}
          onCerrar={() => setModalArchivar(null)}
        />
      )}
      <EstimadorPrecio
        open={modalEstimador}
        onClose={() => { setModalEstimador(false); setCotizacionEnEstimador(null); }}
        clientes={clientes}
        nextId={nextId}
        cotizacionExistente={cotizacionEnEstimador}
        onActualizarCotizacion={async (id, cot) => {
          const existente = pedidos.find(p => p.id === id);
          if (!existente) return;
          // Solo lo que el estimador recalculó; el resto de la fila no se toca.
          const cambios = {
            cliente: cot.cliente,
            telefono: cot.telefono,
            tipoPrenda: cot.tipoPrenda,
            tallasItems: cot.tallasItems,
            modoRegistro: cot.modoRegistro,
            precio: cot.precio,
            desgloseEstimador: cot.desgloseEstimador,
          };
          const guardado = await dbParche(id, cambios);
          if (!guardado) return;
          setPedidos(prev => prev.map(p => p.id === id ? { ...p, ...cambios } : p));
          pushToast(`COT-${String(id).padStart(4, "0")} actualizada con nuevos precios`, "success");
        }}
        onGuardarCotizacion={(cot) => {
          // Abre el FormPedido precargado con los datos del estimador
          // (cliente, tel, items, precio) + flag esCotizacion=true. El
          // user completa fecha entrega, descripción, tela, color, etc.
          // y al guardar queda con el mismo formato que un pedido.
          const borrador = {
            ...PEDIDO_BASE,
            ...cot,
            esCotizacion: true,
            // Sin id → el FormPedido lo trata como edición de un draft;
            // guardarPedido(f) asigna nextId al guardar.
          };
          setModalEstimador(false);
          setModal(borrador);
        }}
      />
      {modalIA && (
        <Suspense fallback={null}>
        <ModalAsistenteIA
          rol={rol}
          onCrearPedido={(p) => {
            setModalIA(false);
            guardarPedido(p, true);
          }}
          onAbrir={(p) => {
            setModalIA(false);
            setModal(p || "nuevo");
          }}
          onCerrar={() => setModalIA(false)}
        />
        </Suspense>
      )}
      {modal && (
        <Modal
          title={
            modal === "nuevo"
              ? "✂️ Nuevo Pedido"
              : modal.importado && !modal.id
              ? "📗 Pedido importado de Excel"
              : modal.esCotizacion
              ? (modal.id
                  ? "🧮 Cotización COT-" + String(modal.id).padStart(4, "0")
                  : "🧮 Nueva Cotización")
              : "✏️ Editar N°" + String(modal.id).padStart(4, "0")
          }
          onClose={() => (cancelarFormRef.current ? cancelarFormRef.current() : setModal(null))}
        >
          {modal === "nuevo" && (
            <button
              onClick={() => {
                setModal(null);
                setModalIA(true);
              }}
              style={{
                width: "100%",
                padding: "11px",
                borderRadius: 10,
                border: "1.5px solid #1A5276",
                background: "#EBF5FB",
                color: "#1A5276",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 700,
                marginBottom: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              {"\uD83E\uDD16 Registrar con Asistente IA (voz o texto)"}
            </button>
          )}
          {modal === "nuevo" && (
            <>
              <button
                onClick={() => document.getElementById("imp-excel-pedido")?.click()}
                style={{
                  width: "100%",
                  padding: "11px",
                  borderRadius: 10,
                  border: "1.5px solid #1D6A3A",
                  background: "#F0FFF4",
                  color: "#1D6A3A",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 700,
                  marginBottom: 14,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {"\uD83D\uDCD7 Importar Excel de medidas (formato del taller)"}
              </button>
              <input
                id="imp-excel-pedido"
                type="file"
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                onChange={async e => {
                  const f = e.target.files && e.target.files[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    const { borrador, resumen } = await importarExcelPedido(f);
                    pushToast(
                      "\uD83D\uDCD7 " + resumen.personas + " personas importadas (" +
                        resumen.tablas.map(t => t.tipo + " " + t.filas).join(", ") + ") \u2014 revis\u00E1 y guard\u00E1",
                      "success", 5000
                    );
                    setModal({ ...borrador, importado: true });
                  } catch (err) {
                    pushToast(err.message, "error", 6000);
                  }
                }}
              />
            </>
          )}
          <FormPedido
            key={modal === "nuevo" && seedDuplicar ? seedKey : (modal === "nuevo" ? "nuevo" : (modal && modal.id) || "blank")}
            initial={modal !== "nuevo" ? modal : seedDuplicar}
            onSave={async f => {
              // Pasarlo a «Entregado» desde el formulario también pregunta.
              const previo = modal && typeof modal === "object" ? modal : null;
              const vivo = previo && previo.id ? pedidos.find(p => p.id === previo.id) : null;
              const pagosSinTocar = vivo && JSON.stringify(f.abonos ?? null) === JSON.stringify(previo.abonos ?? null);
              const actual = pagosSinTocar ? { ...f, abonos: vivo.abonos } : f;
              let pago = {};
              if (debePreguntarPago(actual, (vivo || previo || {}).estatus, f.estatus, esAdmin)) {
                pago = await preguntarPago(actual);
                if (!pago) return;
              }
              setSeedDuplicar(null);
              guardarPedido({ ...f, ...pago });
            }}
            onCancel={() => { setSeedDuplicar(null); setModal(null); }}
            cancelarRef={cancelarFormRef}
            rol={rol}
            pedidosExistentes={pedidos}
            clientes={clientes}
            catalogo={catalogo}
          />
        </Modal>
      )}
      {detalle && (
        <DetallePedidoModal
          // La llave es el número del pedido: al saltar a OTRO pedido (enlaces
          // "viene de…") el detalle se arma de cero. Sin esto quedaban pegados
          // los datos del pedido anterior — razón social, NIT, emisor, el enlace
          // de medidas y hasta el "Deshacer", que podía escribir encima de otro.
          key={detalle.id}
          pedido={detalle}
          pedidos={pedidos}
          asignaciones={asignaciones}
          inventario={inventario}
          recetas={recetas}
          costosBase={costosBase}
          catalogo={catalogo}
          esAdmin={esAdmin}
          bordados={bordados}
          cuellos={cuellos}
          onVerPedido={(p) => setDet(p)}
          onClose={() => setDet(null)}
          onCambiarEstatus={(nuevo) => cambiarEstatus(detalle.id, nuevo)}
          onCambiarCosturera={async (nuevo) => {
            // Mismo trato que el estatus: aviso, error visible y Deshacer de 6 s
            // (antes se guardaba sin esperar y sin avisar si fallaba).
            const anterior = detalle.costurera;
            if (anterior === nuevo) return;
            const actualizado = { ...detalle, costurera: nuevo };
            setDet(actualizado);
            setPedidos((prev) =>
              prev.map((p) => (p.id === detalle.id ? actualizado : p))
            );
            const ok = await dbParche(detalle.id, { costurera: nuevo });
            if (!ok) return;
            pushUndo(`Costurera → ${nuevo}`, async () => {
              const revertido = { ...actualizado, costurera: anterior };
              setDet((d) => (d && d.id === detalle.id ? revertido : d));
              setPedidos((prev) => prev.map((p) => (p.id === detalle.id ? revertido : p)));
              await dbParche(detalle.id, { costurera: anterior });
            });
          }}
          onVerFoto={(imgs, idx) => setVisor({ imgs, idx })}
          onIrABordados={() => {
            setSec("bordados");
            setDet(null);
          }}
          onIrACuellos={() => {
            setSec("cuellos");
            setDet(null);
          }}
          onCrearBordadoVinc={async () => {
            // Crea y guarda un registro nuevo: un toque accidental dejaba un
            // bordado huérfano que había que borrar a mano.
            const ok = await pushConfirm({
              titulo: "Crear bordado vinculado",
              msg: `Se crea un bordado nuevo para ${detalle.cliente || "este pedido"} y se abre en Bordados.`,
              okLabel: "Sí, crear",
            });
            if (!ok) return;
            const nb = {
              id: nextBordId,
              cliente: detalle.cliente,
              telefono: detalle.telefono || "",
              confRef: String(detalle.id),
              soporte: detalle.tipoPrenda || "",
              estatus: "Dise\u00F1o",
              fecha: hoy(),
              anticipo: "",
              precioU: "",
              precioT: "",
              "dise\u00F1o": "",
              puntadas: "",
              hilos: "",
              posicion: "Pecho izquierdo",
              "estadoDise\u00F1o": "Pendiente dise\u00F1ar",
              esNuevo: "nuevo",
              abonos: [],
              notas:
                "Creado desde confecci\u00F3n N\u00B0" +
                String(detalle.id).padStart(4, "0"),
            };
            // Alta pura: si otro aparato ya usó ese número, se toma el siguiente
            // libre (antes se guardaba encima del bordado que ya lo tenía).
            try {
              const idReal = await gsBordCrear(nb);
              nb.id = idReal;
              setBordados((prev) => [...prev, nb]);
              setNextBordId((n) => Math.max(n, idReal + 1));
            } catch (e) {
              console.error("crear bordado vinculado:", e);
              pushToast("No se pudo crear el bordado. Revise la conexión e intente de nuevo.", "error", 6000);
              return;
            }
            setSec("bordados");
            setDet(null);
          }}
          onCrearCuelloVinc={async () => {
            const ok = await pushConfirm({
              titulo: "Crear cuello vinculado",
              msg: `Se crea un pedido de cuellos nuevo para ${detalle.cliente || "este pedido"} y se abre en Cuellos.`,
              okLabel: "Sí, crear",
            });
            if (!ok) return;
            const nc = {
              id: nextCuelId,
              cliente: detalle.cliente,
              telefono: detalle.telefono || "",
              confRef: String(detalle.id),
              cantidad: "1",
              material: "Acr\u00EDlico",
              calibre: "Medio",
              estatus: "Pendiente",
              fecha: hoy(),
              anticipo: "",
              precioU: "",
              precioT: "",
              cuello: { activa: true, largo: "", ancho: "", colores: "" },
              puno: { activa: false, largo: "", ancho: "", colores: "" },
              banda: { activa: false, largo: "", ancho: "", colores: "" },
              abonos: [],
              notas:
                "Creado desde confecci\u00F3n N\u00B0" +
                String(detalle.id).padStart(4, "0"),
            };
            try {
              const idReal = await gsCuelCrear(nc);
              nc.id = idReal;
              setCuellos((prev) => [...prev, nc]);
              setNextCuelId((n) => Math.max(n, idReal + 1));
            } catch (e) {
              console.error("crear cuello vinculado:", e);
              pushToast("No se pudo crear el cuello. Revise la conexión e intente de nuevo.", "error", 6000);
              return;
            }
            setSec("cuellos");
            setDet(null);
          }}
          onWhatsApp={() => {
            copiarWA(detalle, esAdmin);
            pushToast("Mensaje de WhatsApp copiado. Péguelo en el chat.", "success");
          }}
          onExportarPDF={() => exportarPedidoPDF(detalle, "confeccion")}
          onImprimirProduccion={(opts) => imprimirProduccion(detalle, pedidos, opts)}
          onImprimirEntrega={() => imprimirEntrega(detalle)}
          onAbrirEdicion={() => {
            setModal(detalle);
            setDet(null);
          }}
        />
      )}
      {visor && (
        <VisorImagenes
          imgs={visor.imgs}
          idx={visor.idx}
          setIdx={(i) => setVisor((v) => ({ ...v, idx: i }))}
          onCerrar={() => setVisor(null)}
        />
      )}
      {errorFotos.length > 0 && (
        <ModalErrorFotos
          errores={errorFotos}
          onCerrar={() => setErrorFotos([])}
        />
      )}
      {modalActMedidas && (
        <ModalActMedidas
          pedido={modalActMedidas.pedido}
          cliente={modalActMedidas.cliente}
          onActualizar={() => {
            const cli = {
              ...modalActMedidas.cliente,
              medidas: {
                ...(modalActMedidas.cliente.medidas || {}),
                ...modalActMedidas.pedido.medidas,
              },
            };
            setClientes((prev) =>
              prev.map((c) => (c.id === cli.id ? cli : c))
            );
            gsClientesGuardar(cli);
            setModalActMedidas(null);
          }}
          onCerrar={() => setModalActMedidas(null)}
        />
      )}
      {confirmar && (
        <ModalConfirmarBorrar
          onCancelar={() => setConf(null)}
          onConfirmar={() => eliminar(confirmar)}
        />
      )}
      <Toaster />
      <ConfirmDialog />
      <ConexionStatus />
      <InstallPrompt />
      {pedidoVerVersiones && (
        <Suspense fallback={null}>
          <ModalVersionesPedido
            pedido={pedidoVerVersiones}
            onClose={() => setPedidoVerVersiones(null)}
            onRestaurado={() => { setPedidoVerVersiones(null); refrescar(); }}
          />
        </Suspense>
      )}
      {cotEnviarEmail && (
        <Suspense fallback={null}>
          <ModalEnviarCotizacion
            cotizacion={cotEnviarEmail}
            onClose={() => setCotEnviarEmail(null)}
          />
        </Suspense>
      )}
      {esAdmin && (
        <RecordatorioInicio
          pedidos={pedidos}
          onIrAVencidos={() => { setSec("pedidos"); setBusq(""); setFiltro("Vencidos"); }}
          onIrAProximos={() => { setSec("calendario"); }}
          onIrACotizaciones={() => { setSec("cotizaciones"); }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

