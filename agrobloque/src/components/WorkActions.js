import React from 'react'
import { useNavigate } from 'react-router-dom'
import { canPerformAction } from '../lib/permissions'
import UnifiedFormModal from './UnifiedFormModal'

// Acción rápida universal («Registrar trabajo» del Inicio, en escritorio).
// Los accesos con ?nuevo=1 abren directamente el alta; Fumigaciones primero muestra su resumen e historial.
export const workOptions = [
  { key: 'cosecha', path: '/cosecha?nuevo=1', icon: 'ti-basket', label: 'Registrar cosecha', detail: 'Kilos por bloque', tone: 'bloques' },
  { key: 'fumigaciones', path: '/fumigaciones', icon: 'ti-spray', label: 'Fumigaciones', detail: 'Ver historial y registrar', tone: 'alerta' },
  { key: 'plan_nutricional', path: '/fertilizaciones?nuevo=1', icon: 'ti-droplet', label: 'Nueva fertilización', detail: 'Aplicación puntual', tone: 'agua' },
  { key: 'agenda', path: '/agenda?nuevo=1', icon: 'ti-calendar-plus', label: 'Tarea en agenda', detail: 'Para hoy o más adelante', tone: 'neutral' },
  { key: 'vivero', path: '/vivero?nuevo=1', icon: 'ti-seeding', label: 'Lote de plantines', detail: 'Siembra y bandejas', tone: 'agua' },
  { key: 'asistencia', path: '/asistencia', icon: 'ti-users', label: 'Asistencia', detail: 'Planilla del día', tone: 'finanzas' },
]
export const availableWork = (role, isGuest) => isGuest ? [] : workOptions.filter(item => canPerformAction(role, item.key, 'create'))

// Botón «+» de la barra inferior del móvil: solo cargas frecuentes del campo, y cada una abre directo su formulario
// (la pantalla destino lee ?nuevo=1 con useAccionNueva). Nada de navegación entre pantallas: eso va en «Módulos».
export const quickOptions = [
  { key: 'cosecha', path: '/cosecha?nuevo=1', icon: 'ti-basket', label: 'Registrar cosecha', detail: 'Kilos por bloque', tone: 'bloques' },
  { key: 'fumigaciones', path: '/fumigaciones?nuevo=1', icon: 'ti-spray', label: 'Nueva fumigación', detail: 'Productos y bloques', tone: 'alerta' },
  { key: 'plan_nutricional', path: '/fertilizaciones?nuevo=1', icon: 'ti-droplet', label: 'Fertilización / plan', detail: 'Aplicación o plan', tone: 'agua' },
  { key: 'agenda', path: '/agenda?nuevo=1', icon: 'ti-calendar-plus', label: 'Nueva tarea en agenda', detail: 'Hoy o después', tone: 'neutral' },
  { key: 'costos', path: '/costos?nuevo=1', icon: 'ti-coin', label: 'Registrar costo / compra', detail: 'Gasto del campo', tone: 'finanzas' },
]
export const accionesRapidas = (role, isGuest) => isGuest ? [] : quickOptions.filter(item => canPerformAction(role, item.key, 'create'))

export default function WorkActions({ open = true, role, isGuest, onClose, variante = 'completa' }) {
  const navigate = useNavigate()
  const rapida = variante === 'rapida'
  const opciones = rapida ? accionesRapidas(role, isGuest) : availableWork(role, isGuest)
  // Se cierra y se navega a la vez: la hoja se desliza hacia abajo mientras la pantalla destino ya abre su formulario.
  const ir = path => { onClose(); navigate(path) }
  return (
    <UnifiedFormModal
      open={open}
      tone="bloques"
      icon="ti-plus"
      eyebrow="Registrar"
      title="¿Qué vas a registrar?"
      subtitle={rapida ? 'Tocá una opción y se abre el formulario.' : 'Elegí el trabajo y te llevamos directo al formulario.'}
      label="Registrar trabajo"
      onClose={onClose}
      submitLabel={null}
      cancelLabel="Cerrar"
    >{() => opciones.length === 0
      ? <p className="apple-empty">Tu usuario no tiene acciones de registro habilitadas.</p>
      : <div className={`apple-quick${rapida ? ' apple-quick--lista' : ''}`}>{opciones.map((item, i) => (
        <button type="button" className="apple-quick__item" key={item.key} data-tone={item.tone} data-autofocus={i === 0 ? '' : undefined} onClick={() => ir(item.path)}>
          <span className="apple-quick__icon" aria-hidden="true"><i className={`ti ${item.icon}`} /></span>
          {rapida
            ? <><span className="apple-quick__texto"><strong>{item.label}</strong><small>{item.detail}</small></span><i className="ti ti-chevron-right apple-quick__ir" aria-hidden="true" /></>
            : <><strong>{item.label}</strong><small>{item.detail}</small></>}
        </button>
      ))}</div>}</UnifiedFormModal>
  )
}
