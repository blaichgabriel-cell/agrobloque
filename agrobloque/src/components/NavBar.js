import React, { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { filterTabsByRole } from '../lib/permissions'
import { gruposDeModulos, rutaActiva } from '../lib/modulos'
import WorkActions, { accionesRapidas } from './WorkActions'
import { OPERACIONES, OPERACION_STORAGE_KEY, operacionesPermitidas } from './MobileChrome'
import { useVolverAlPanel } from './Soporte'

// Modo Plataforma (administradores generales sin empresa abierta): solo las 5 vistas del panel.
const plataformaTabs = [
  { path: '/plataforma', icon: 'ti-building-community', label: 'Empresas' },
  { path: '/plataforma/soporte', icon: 'ti-shield-check', label: 'Soporte' },
  { path: '/plataforma/planes', icon: 'ti-credit-card', label: 'Planes' },
  { path: '/plataforma/errores', icon: 'ti-bug', label: 'Errores' },
  { path: '/plataforma/equipo', icon: 'ti-shield-lock', label: 'Equipo' },
]

const SALIDA_HOJA_MS = 240

const leerOperacion = () => {
  try { return window.localStorage.getItem(OPERACION_STORAGE_KEY) } catch (e) { return null }
}

// Mantiene la hoja montada mientras dura su animación de salida: `cerrando` es verdadero durante ese tiempo.
function usePresencia(abierto, ms) {
  const [montado, setMontado] = useState(abierto)
  useEffect(() => {
    if (abierto) { setMontado(true); return undefined }
    const sinMovimiento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const espera = window.setTimeout(() => setMontado(false), sinMovimiento ? 0 : ms)
    return () => window.clearTimeout(espera)
  }, [abierto, ms])
  return { visible: abierto || montado, cerrando: !abierto && montado }
}

export default function NavBar({ isGuest = false, role, modo = 'campo', isPlatformAdmin = false, contexto = { activo: false } }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [showMore, setShowMore] = useState(false)
  const [work, setWork] = useState(false)
  const { visible: hojaVisible, cerrando } = usePresencia(showMore, SALIDA_HOJA_MS)
  const { volver, ocupado: volviendo } = useVolverAlPanel()
  const ruta = location.pathname
  const operaciones = operacionesPermitidas(role)
  // Hoja «Módulos»: TODOS los módulos del rol, agrupados como en el menú de escritorio.
  const grupos = gruposDeModulos(role, isGuest)
  const actual = grupos.flatMap(grupo => grupo.items).find(item => rutaActiva(item.path, ruta))
  const puedeBloques = filterTabsByRole([{ path: '/mapa' }], role, isGuest).length > 0
  const canWork = accionesRapidas(role, isGuest).length > 0
  // La pestaña «Módulos» se marca activa solo cuando estás en una pantalla que no tiene pestaña propia.
  const enOtraPestana = ruta === '/' || ruta === '/mapa' || ruta.startsWith('/bloque/') || OPERACIONES.some(op => op.path === ruta)
  const enModulos = !enOtraPestana && Boolean(actual)

  useEffect(() => { setShowMore(false) }, [ruta])
  useEffect(() => {
    if (!showMore) return undefined
    const close = event => { if (event.key === 'Escape') setShowMore(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [showMore])

  // Elegir un módulo navega al instante; la hoja se desliza hacia abajo mientras la pantalla nueva ya carga.
  const go = path => { setShowMore(false); navigate(path) }
  const irOperacion = () => {
    const guardada = leerOperacion()
    const destino = operaciones.find(op => op.path === guardada) || operaciones[0]
    if (destino) go(destino.path)
  }

  if (modo === 'plataforma') return <nav className="ag-bottom-nav ag-bottom-nav--plataforma sb-anim" aria-label="Navegación de la plataforma">
    {plataformaTabs.map(tab => <button key={tab.path} aria-current={ruta === tab.path ? 'page' : undefined} onClick={() => navigate(tab.path)}><i className={'ti ' + tab.icon} aria-hidden="true" /><span>{tab.label}</span></button>)}
  </nav>

  const tab = (clave, { icono, etiqueta, activa, onClick, extra = {} }) => <button type="button" key={clave} aria-current={activa ? 'page' : undefined} onClick={onClick} {...extra}><i className={'ti ' + icono} aria-hidden="true" /><span>{etiqueta}</span></button>
  const estado = cerrando ? 'cerrando' : 'abierto'

  return <>
    {hojaVisible && <button type="button" className="ag-more-backdrop" data-estado={estado} aria-label="Cerrar menú" tabIndex={-1} onClick={() => setShowMore(false)} />}
    {hojaVisible && <section id="ag-more-menu" className="ag-more-menu ag-modulos" data-estado={estado} role="dialog" aria-label="Módulos">
      <header className="ag-modulos__cabeza">
        <h2>Módulos</h2>
        {actual && <p className="ag-modulos__donde" data-tone={actual.tone}><i className={'ti ' + actual.icon} aria-hidden="true" /><span>Estás en <strong>{actual.label}</strong></span></p>}
      </header>
      {isPlatformAdmin && <button type="button" className="ag-modulos__panel" disabled={volviendo} onClick={() => { setShowMore(false); if (contexto.activo) volver(); else navigate('/plataforma') }}>
        <span className="ag-modulos__icono" data-tone="finanzas" aria-hidden="true"><i className="ti ti-building-community" /></span>
        <span><strong>{contexto.activo ? 'Volver al Panel AgroBloque' : 'Panel AgroBloque'}</strong><small>{contexto.activo ? 'Salir de esta empresa y volver al panel' : 'Empresas, soporte y planes'}</small></span>
        <i className="ti ti-chevron-right" aria-hidden="true" />
      </button>}
      {grupos.map(grupo => <div className="ag-modulos__grupo" key={grupo.titulo}>
        <h3>{grupo.titulo}</h3>
        <div>{grupo.items.map(item => {
          const aqui = actual?.path === item.path
          return <button type="button" key={item.path} data-tone={item.tone} aria-current={aqui ? 'page' : undefined} onClick={() => go(item.path)}>
            <span className="ag-modulos__icono" aria-hidden="true"><i className={'ti ' + item.icon} /></span>
            <span className="ag-modulos__etiqueta">{item.label}</span>
          </button>
        })}</div>
      </div>)}
    </section>}
    <nav className="ag-bottom-nav ag-tabbar" aria-label="Navegación principal">
      {tab('inicio', { icono: 'ti-home', etiqueta: 'Inicio', activa: ruta === '/', onClick: () => go('/') })}
      {puedeBloques && tab('bloques', { icono: 'ti-layout-grid', etiqueta: 'Bloques', activa: ruta === '/mapa' || ruta.startsWith('/bloque/'), onClick: () => go('/mapa') })}
      {canWork && <button type="button" className="ag-nav-create" aria-label="Acciones rápidas: registrar" aria-haspopup="dialog" onClick={() => { setShowMore(false); setWork(true) }}><i className="ti ti-plus" aria-hidden="true" /><span>Registrar</span></button>}
      {operaciones.length > 0 && tab('operacion', { icono: 'ti-tractor', etiqueta: 'Operación', activa: OPERACIONES.some(op => op.path === ruta), onClick: irOperacion })}
      {grupos.length > 0 && tab('modulos', { icono: showMore ? 'ti-x' : 'ti-grid-dots', etiqueta: 'Módulos', activa: showMore || enModulos, onClick: () => setShowMore(value => !value), extra: { 'aria-controls': 'ag-more-menu', 'aria-expanded': showMore } })}
    </nav>
    <WorkActions variante="rapida" open={work} role={role} isGuest={isGuest} onClose={() => setWork(false)} />
  </>
}
