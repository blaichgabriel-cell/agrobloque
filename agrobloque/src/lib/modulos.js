import { filterTabsByRole } from './permissions'

// Directorio de módulos: una sola fuente para el menú lateral de escritorio (los grupos) y la hoja «Módulos» del móvil
// (grupos, íconos y color de cada módulo). Los grupos van en el mismo orden en los dos.
export const MENU_GRUPOS = [
  { titulo: 'CAMPO', paths: ['/', '/mapa', '/agenda', '/notas', '/calendario', '/vivero'] },
  { titulo: 'OPERACIÓN', paths: ['/cosecha', '/fumigaciones', '/fertilizaciones', '/inventario', '/asistencia'] },
  { titulo: 'GESTIÓN', paths: ['/ventas', '/costos', '/rentabilidad', '/contabilidad', '/cuentas-pagar', '/reportes', '/compradores', '/alertas', '/historial', '/auditoria', '/configuracion'] },
]

// `tone` es el color del módulo (data-tone): bloques = esmeralda, agua = cian, alerta = ámbar/coral, finanzas = índigo/violeta.
export const CATALOGO_MODULOS = {
  '/': { label: 'Inicio', icon: 'ti-home', tone: 'bloques' },
  '/mapa': { label: 'Bloques', icon: 'ti-layout-grid', tone: 'bloques' },
  '/agenda': { label: 'Agenda', icon: 'ti-calendar', tone: 'neutral' },
  '/calendario': { label: 'Calendario', icon: 'ti-calendar-month', tone: 'neutral' },
  '/vivero': { label: 'Vivero', icon: 'ti-seeding', tone: 'agua' },
  '/cosecha': { label: 'Cosecha', icon: 'ti-basket', tone: 'bloques' },
  '/fumigaciones': { label: 'Fumigaciones', icon: 'ti-spray', tone: 'alerta' },
  '/fertilizaciones': { label: 'Fertilizaciones', icon: 'ti-droplet', tone: 'agua' },
  '/inventario': { label: 'Inventario', icon: 'ti-box', tone: 'neutral' },
  '/asistencia': { label: 'Asistencia', icon: 'ti-users', tone: 'neutral' },
  '/ventas': { label: 'Ventas', icon: 'ti-cash-register', tone: 'finanzas' },
  '/costos': { label: 'Costos', icon: 'ti-coin', tone: 'finanzas' },
  '/rentabilidad': { label: 'Rentabilidad', icon: 'ti-chart-line', tone: 'finanzas' },
  '/contabilidad': { label: 'Contabilidad', icon: 'ti-calculator', tone: 'finanzas' },
  '/cuentas-pagar': { label: 'Cuentas a pagar', icon: 'ti-receipt-2', tone: 'finanzas' },
  '/reportes': { label: 'Reportes', icon: 'ti-chart-bar', tone: 'finanzas' },
  '/compradores': { label: 'Compradores', icon: 'ti-building-store', tone: 'finanzas' },
  '/alertas': { label: 'Alertas', icon: 'ti-bell-ringing', tone: 'alerta' },
  '/historial': { label: 'Historial', icon: 'ti-timeline', tone: 'neutral' },
  '/auditoria': { label: 'Auditoría', icon: 'ti-history', tone: 'neutral' },
  '/configuracion': { label: 'Configuración', icon: 'ti-settings', tone: 'neutral' },
}

// ¿La ruta actual pertenece a este módulo? (la ficha de un bloque cuenta como «Bloques»).
export const rutaActiva = (path, ruta) => {
  if (path === '/') return ruta === '/'
  if (path === '/mapa') return ruta === '/mapa' || ruta.startsWith('/bloque/')
  if (path === '/agenda') return ruta === '/agenda' || ruta.startsWith('/agenda/') || ruta.startsWith('/notas')
  return ruta === path || ruta.startsWith(`${path}/`)
}

// Todos los módulos que el rol puede abrir, agrupados como en el menú de escritorio.
export const gruposDeModulos = (role, isGuest = false) => MENU_GRUPOS
  .map(grupo => ({
    titulo: grupo.titulo,
    items: filterTabsByRole(
      grupo.paths.filter(path => CATALOGO_MODULOS[path]).map(path => ({ path, ...CATALOGO_MODULOS[path] })),
      role,
      isGuest,
    ),
  }))
  .filter(grupo => grupo.items.length > 0)
