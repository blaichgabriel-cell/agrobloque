import React, { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { Notice, Skeleton } from '../components/UI'
import UnifiedFormModal, { ModalSection, ModalGrid, ModalField, ModalGroup, DateQuickField, ChoiceChips, BlockChips, resumenPie } from '../components/UnifiedFormModal'
import ModalConfirm from '../components/ModalConfirm'
import NotasPanel from '../components/NotasPanel'
import { moonPhase, MOON_PHASES } from '../lib/moon'
import { useCan } from '../lib/RoleContext'
import { useCurrentTime } from '../lib/useCurrentTime'
import { useAccionNueva } from '../lib/useAccionNueva'

const TIPOS = {
  fumigacion: { label:'Fumigación', icon:'ti-spray' },
  fertiriego: { label:'Fertiriego', icon:'ti-droplet' },
  cosecha: { label:'Cosecha', icon:'ti-cut' },
  evaluacion: { label:'Evaluación', icon:'ti-clipboard-list' },
  otro: { label:'Otro', icon:'ti-pin' },
}
const VISTAS = [['tareas', 'Tareas', 'ti-checklist'], ['calendario', 'Calendario', 'ti-calendar-month'], ['notas', 'Notas', 'ti-notes']]

const fechaLocal = fecha => `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
const aFecha = iso => new Date(`${iso}T12:00:00`)
const sumarDias = (iso, dias) => { const fecha = aFecha(iso); fecha.setDate(fecha.getDate() + dias); return fechaLocal(fecha) }
const diaCorto = iso => aFecha(iso).toLocaleDateString('es-PY', { weekday:'short', day:'numeric', month:'short' })
const horaDe = tarea => tarea.hora_programada ? String(tarea.hora_programada).slice(0, 5) : ''
const porHora = (a, b) => `${a.fecha_programada || ''} ${horaDe(a) || '99'}`.localeCompare(`${b.fecha_programada || ''} ${horaDe(b) || '99'}`)

// «Cuándo» en palabras: hace 3 días, ayer, hoy, mañana o el día de la semana.
const cuando = (iso, hoy) => {
  if (!iso) return 'Sin fecha'
  const dias = Math.round((aFecha(iso) - aFecha(hoy)) / 86400000)
  if (dias === 0) return 'Hoy'
  if (dias === 1) return 'Mañana'
  if (dias === -1) return 'Ayer'
  if (dias < 0) return `Hace ${-dias} días`
  return diaCorto(iso)
}

export default function Agenda({ campoActivo = null, vistaInicial = 'tareas', titulo = 'Agenda' }) {
  const can = useCan('agenda')
  const hoy = fechaLocal(useCurrentTime())
  const [tareas, setTareas] = useState([])
  const [campos, setCampos] = useState([])
  const [bloques, setBloques] = useState([])
  const [vista, setVista] = useState(vistaInicial)
  const [modal, setModal] = useState(false)
  const [confirmar, setConfirmar] = useState(null)
  const [verHechas, setVerHechas] = useState(false)
  const [series, setSeries] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const formVacio = (fecha = hoy) => ({ id:'', tipo:'otro', descripcion:'', fecha_programada:fecha, hora_programada:'', campo_id:campoActivo?.id || (campos.length === 1 ? campos[0].id : ''), bloque_id:'', prioridad:'normal', responsable:'' })
  const [form, setForm] = useState(() => formVacio())

  const nueva = fecha => { setForm(formVacio(fecha)); setError(''); setModal(true) }
  useAccionNueva(() => nueva(), { permitido: can.create, listo: !loading })

  const fetchTareas = async () => {
    const { data, error } = await supabase.from('tareas').select('*, campos(nombre), bloques(codigo)').order('fecha_programada')
    if (error) setError('No se pudo cargar la agenda.')
    else setTareas((data || []).filter(tarea => !tarea.anulada && !String(tarea.descripcion || '').startsWith('[Cancelada]')))
    setLoading(false)
  }

  useEffect(() => {
    fetchTareas()
    supabase.from('campos').select('*').then(({ data }) => setCampos(data || []))
    supabase.from('bloques').select('*').order('codigo').then(({ data }) => setBloques(data || []))
  }, [])

  const guardarTarea = async () => {
    if (!form.descripcion.trim() || !form.fecha_programada) return setError('Escribí qué hay que hacer y elegí la fecha.')
    setSaving(true); setError('')
    const payload = { tipo:form.tipo, descripcion:form.descripcion.trim(), fecha_programada:form.fecha_programada, hora_programada:form.hora_programada || null, campo_id:form.campo_id || null, bloque_id:form.bloque_id || null, prioridad:form.prioridad || 'normal', responsable:form.responsable || null, updated_at:new Date().toISOString() }
    const ejecutar = datos => form.id ? supabase.from('tareas').update(datos).eq('id', form.id) : supabase.from('tareas').insert({ ...datos, completada:false })
    let result = await ejecutar(payload)
    if (result.error && `${result.error.message || ''}`.toLowerCase().includes('hora_programada')) {
      const { hora_programada, ...compatible } = payload
      result = await ejecutar(compatible)
    }
    if (result.error) { setError('No se pudo guardar la tarea. Revisá la conexión e intentá nuevamente.'); setSaving(false); return }
    await fetchTareas(); setSaving(false); setModal(false)
    toast.success('Tarea guardada', { description:`${payload.descripcion} · ${cuando(payload.fecha_programada, hoy)}` })
  }

  const abrirTarea = t => {
    setForm({ id:t.id, tipo:t.tipo || 'otro', descripcion:t.descripcion || '', fecha_programada:t.fecha_programada || '', hora_programada:horaDe(t), campo_id:t.campo_id || '', bloque_id:t.bloque_id || '', prioridad:t.prioridad || 'normal', responsable:t.responsable || '' })
    setError('')
    setModal(true)
  }

  const cambiarEstado = async (tarea, cambios) => {
    const { data, error } = await supabase.from('tareas').update(cambios).eq('id', tarea.id).select('id').maybeSingle()
    if (error || !data) return false // el aviso del fallo lo muestra writeGuard
    await fetchTareas()
    return true
  }

  const reabrir = tarea => cambiarEstado(tarea, { completada:false, fecha_completada:null, anulada:false, cancelada:false, anulada_at:null, anulada_motivo:null, updated_at:new Date().toISOString() })

  const completar = async tarea => {
    if (await cambiarEstado(tarea, { completada:true, fecha_completada:hoy })) {
      toast.success('Tarea hecha', { description:tarea.descripcion, action:{ label:'Deshacer', onClick:() => reabrir(tarea) } })
    }
  }

  const eliminarTarea = id => {
    const tarea = tareas.find(t => t.id === id)
    setModal(false)
    setConfirmar({ fn: async () => {
      try {
        const ahora = new Date().toISOString()
        const resultado = await supabase.from('tareas').update({ anulada:true, anulada_at:ahora, anulada_motivo:'Eliminada por el usuario desde Agenda', updated_at:ahora }).eq('id', id).select('id').maybeSingle()
        if (resultado.error && `${resultado.error.message || ''}`.toLowerCase().includes('anulada')) {
          const compatible = await supabase.from('tareas')
            .update({ completada:true, fecha_completada:hoy, descripcion:`[Cancelada] ${tarea?.descripcion || ''}` })
            .eq('id', id).select('id').maybeSingle()
          if (compatible.error) throw compatible.error
          if (!compatible.data) throw new Error('La tarea no se eliminó. Revisá tus permisos.')
        } else {
          if (resultado.error) throw resultado.error
          if (!resultado.data) throw new Error('La tarea no se eliminó. Revisá tus permisos.')
        }
        setConfirmar(null)
        toast.success('Tarea eliminada')
        await fetchTareas()
      } catch (error) {
        setConfirmar(null)
        setError(`No se pudo eliminar la tarea: ${error.message || 'error desconocido'}`)
      }
    }})
  }

  const fila = (tarea, opciones = {}) => <TareaFila key={tarea.id} tarea={tarea} hoy={hoy} can={can} verCampo={campos.length > 1} onAbrir={abrirTarea} onCompletar={completar} onReabrir={reabrir} {...opciones} />

  const pendientes = tareas.filter(t => !t.completada).sort(porHora)
  const hechas = tareas.filter(t => t.completada).sort((a, b) => String(b.fecha_completada || b.fecha_programada).localeCompare(String(a.fecha_completada || a.fecha_programada)))
  const limite = sumarDias(hoy, 7)
  const atrasadas = pendientes.filter(t => t.fecha_programada && t.fecha_programada < hoy)
  const deHoy = pendientes.filter(t => t.fecha_programada === hoy)
  const proximas = pendientes.filter(t => t.fecha_programada > hoy && t.fecha_programada <= limite)
  const despues = pendientes.filter(t => !t.fecha_programada || t.fecha_programada > limite)

  // Las repeticiones lejanas de un mismo plan se juntan en una sola fila para que no tapen el resto.
  const gruposDespues = Object.values(despues.reduce((mapa, t) => {
    const clave = t.origen_tipo ? `${t.origen_tipo}|${t.descripcion}` : t.id
    mapa[clave] = mapa[clave] || { clave, tareas:[] }
    mapa[clave].tareas.push(t)
    return mapa
  }, {}))

  const tipo = TIPOS[form.tipo] || TIPOS.otro
  const bloquesDelCampo = bloques.filter(b => b.campo_id === form.campo_id && (b.activo !== false || b.id === form.bloque_id))
  const soloLectura = Boolean(form.id) && !can.edit

  return (
    <div className="ag-page agd-page">
      <header className="agd-header">
        <div>
          <small>Planificación</small>
          <h1 className="ag-page-title">{titulo}</h1>
        </div>
        {can.create && vista !== 'notas' && <button type="button" className="bl-btn-solid agd-new" onClick={() => nueva()}><i className="ti ti-plus" aria-hidden="true" />Nueva tarea</button>}
      </header>

      <div className="SegmentedControl agd-switch" role="tablist" aria-label="Vista de la agenda">
        {VISTAS.map(([clave, etiqueta, icono]) => <button type="button" role="tab" key={clave} className={vista === clave ? 'active' : ''} aria-selected={vista === clave} onClick={() => setVista(clave)}><i className={`ti ${icono}`} aria-hidden="true" />{etiqueta}</button>)}
      </div>

      <Notice tone="error">{!modal && error}</Notice>

      {vista === 'notas' ? <NotasPanel modulo="bloc_notas" modulos={['bloc_notas','agenda']} moduloDestino="bloc_notas" permisoModulo="agenda" titulo="Notas sin fecha" mostrarFecha={false} limite={null} modoPagina permitirAsignarBloque />
        : loading ? <Skeleton rows={4} label="Cargando agenda" />
        : vista === 'calendario' ? <Calendario tareas={tareas} hoy={hoy} fila={fila} onNueva={can.create ? nueva : null} />
        : <div className="agd-list">
          {atrasadas.length > 0 && <Grupo titulo="Atrasadas" total={atrasadas.length} tono="atrasada">{atrasadas.map(t => fila(t))}</Grupo>}
          <Grupo titulo="Hoy" total={deHoy.length} tono="hoy">
            {deHoy.length ? deHoy.map(t => fila(t)) : <li className="agd-empty"><i className="ti ti-circle-check" aria-hidden="true" />No hay nada pendiente para hoy.</li>}
          </Grupo>
          {proximas.length > 0 && <Grupo titulo="Próximos 7 días" total={proximas.length}>{proximas.map(t => fila(t))}</Grupo>}
          {despues.length > 0 && <Grupo titulo="Más adelante" total={despues.length}>
            {gruposDespues.map(({ clave, tareas:serie }) => <React.Fragment key={clave}>
              {(series[clave] ? serie : serie.slice(0, 1)).map(t => fila(t))}
              {serie.length > 1 && <li><button type="button" className="agd-more" aria-expanded={Boolean(series[clave])} onClick={() => setSeries(actual => ({ ...actual, [clave]:!actual[clave] }))}><i className={`ti ${series[clave] ? 'ti-chevron-up' : 'ti-repeat'}`} aria-hidden="true" />{series[clave] ? 'Ocultar repeticiones' : `Ver ${serie.length - 1} más de este plan`}</button></li>}
            </React.Fragment>)}
          </Grupo>}
          {hechas.length > 0 && <section className="agd-done">
            <button type="button" className="agd-more" aria-expanded={verHechas} onClick={() => setVerHechas(v => !v)}><i className={`ti ${verHechas ? 'ti-chevron-up' : 'ti-chevron-down'}`} aria-hidden="true" />{verHechas ? 'Ocultar las hechas' : `Ver las hechas (${hechas.length})`}</button>
            {verHechas && <ul className="agd-card">{hechas.slice(0, 50).map(t => fila(t))}</ul>}
          </section>}
        </div>}

      <UnifiedFormModal
        open={modal}
        tone="bloques"
        icon={tipo.icon}
        eyebrow="Agenda"
        title={soloLectura ? 'Tarea' : form.id ? 'Editar tarea' : 'Nueva tarea'}
        label="Tarea de la agenda"
        busy={saving}
        onClose={() => { setModal(false); setError('') }}
        onSubmit={guardarTarea}
        submitLabel={soloLectura ? null : form.id ? 'Guardar cambios' : 'Guardar tarea'}
        secondary={form.id && can.delete ? <button type="button" className="apple-btn apple-btn--ghost agd-delete" onClick={() => eliminarTarea(form.id)}>Eliminar</button> : null}
        error={modal ? error : ''}
        summary={resumenPie([
          { solo: tipo.label },
          { solo: form.fecha_programada ? diaCorto(form.fecha_programada) + (form.hora_programada ? ` · ${form.hora_programada}` : '') : '' },
        ])}
      >{() => <>
        <ModalSection title="Qué hay que hacer" icon="ti-checklist">
          <ModalField label="Descripción *">
            <textarea className="apple-control" data-autofocus value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion:e.target.value }))} placeholder="Ej: Fumigar contra trips" />
          </ModalField>
          <ModalGroup label="Tipo">
            <ChoiceChips wrap label="Tipo de tarea" value={form.tipo} onChange={valor => setForm(f => ({ ...f, tipo:valor }))} options={Object.entries(TIPOS).map(([value, t]) => ({ value, label:t.label, icon:t.icon }))} />
          </ModalGroup>
        </ModalSection>

        <ModalSection title="Cuándo" icon="ti-calendar-event">
          <ModalGrid>
            <DateQuickField label="Fecha" required value={form.fecha_programada} max="2100-12-31" atajos={[{ etiqueta:'Hoy', dias:0 }, { etiqueta:'Mañana', dias:1 }, { etiqueta:'En 7 días', dias:7 }]} onChange={fecha_programada => setForm(f => ({ ...f, fecha_programada }))} />
            <ModalField label="Hora (opcional)">
              <input className="apple-control" type="time" value={form.hora_programada} onChange={e => setForm(f => ({ ...f, hora_programada:e.target.value }))} />
            </ModalField>
          </ModalGrid>
        </ModalSection>

        <ModalSection title="Dónde (opcional)" icon="ti-map-pin">
          {(campos.length > 1 || !form.campo_id) && <ModalField label="Campo">
            <select className="apple-control" value={form.campo_id} onChange={e => setForm(f => ({ ...f, campo_id:e.target.value, bloque_id:'' }))}>
              <option value="">Sin campo</option>
              {campos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </ModalField>}
          {form.campo_id && <BlockChips single label="Bloque" required={false} bloques={bloquesDelCampo} seleccionados={form.bloque_id ? [form.bloque_id] : []} onToggle={id => setForm(f => ({ ...f, bloque_id:f.bloque_id === id ? '' : id }))} />}
        </ModalSection>

        <ModalSection title="Responsable y prioridad" icon="ti-user" collapsible defaultOpen={Boolean(form.responsable || form.prioridad !== 'normal')}>
          <ModalField label="Responsable">
            <input className="apple-control" value={form.responsable} onChange={e => setForm(f => ({ ...f, responsable:e.target.value }))} placeholder="Opcional" />
          </ModalField>
          <ModalGroup label="Prioridad">
            <ChoiceChips label="Prioridad" value={form.prioridad} onChange={prioridad => setForm(f => ({ ...f, prioridad }))} options={[{ value:'baja', label:'Baja' }, { value:'normal', label:'Normal' }, { value:'alta', label:'Alta', icon:'ti-flame' }]} />
          </ModalGroup>
        </ModalSection>
      </>}</UnifiedFormModal>

      <ModalConfirm open={Boolean(confirmar)} titulo="¿Eliminar tarea?" mensaje="La tarea desaparecerá de la agenda. No se puede deshacer." textoBoton="Eliminar tarea" onConfirm={confirmar?.fn} onCancel={() => setConfirmar(null)} />
    </div>
  )
}

function Grupo({ titulo, total, tono = '', children }) {
  return <section className={`agd-group ${tono ? `agd-group--${tono}` : ''}`}>
    <h2>{titulo}{total > 0 && <span>{total}</span>}</h2>
    <ul className="agd-card">{children}</ul>
  </section>
}

// Una tarea: el círculo la marca como hecha y el resto de la fila la abre.
function TareaFila({ tarea, hoy, can, verCampo, onAbrir, onCompletar, onReabrir, sinFecha = false }) {
  const tipo = TIPOS[tarea.tipo] || TIPOS.otro
  const clave = TIPOS[tarea.tipo] ? tarea.tipo : 'otro'
  const abre = can.edit || can.delete
  const atrasada = !tarea.completada && tarea.fecha_programada && tarea.fecha_programada < hoy
  const fecha = sinFecha ? '' : tarea.completada ? (tarea.fecha_completada ? `Hecha ${cuando(tarea.fecha_completada, hoy).toLowerCase()}` : 'Hecha') : tarea.fecha_programada === hoy ? '' : cuando(tarea.fecha_programada, hoy)
  const lugar = [verCampo ? tarea.campos?.nombre : '', tarea.bloques?.codigo ? `Bloque ${tarea.bloques.codigo}` : ''].filter(Boolean).join(' · ')
  const Cuerpo = abre ? 'button' : 'div'
  return <li className={`agd-task ${tarea.completada ? 'is-done' : ''} ${atrasada ? 'is-late' : ''}`}>
    {can.edit ? <button type="button" className="agd-check" aria-label={tarea.completada ? `Volver a pendiente: ${tarea.descripcion}` : `Marcar como hecha: ${tarea.descripcion}`} title={tarea.completada ? 'Volver a pendiente' : 'Marcar como hecha'} onClick={() => tarea.completada ? onReabrir(tarea) : onCompletar(tarea)}><span><i className="ti ti-check" aria-hidden="true" /></span></button>
      : <span className="agd-check" aria-hidden="true"><span><i className="ti ti-check" /></span></span>}
    <Cuerpo className="agd-body" {...(abre ? { type:'button', onClick:() => onAbrir(tarea) } : {})}>
      <strong>{tarea.descripcion}</strong>
      <span className="agd-meta">
        <span className="agd-type" data-tipo={clave}><i className={`ti ${tipo.icon}`} aria-hidden="true" />{tipo.label}</span>
        {lugar && <span>{lugar}</span>}
        {tarea.responsable && <span><i className="ti ti-user" aria-hidden="true" />{tarea.responsable}</span>}
        {tarea.prioridad === 'alta' && !tarea.completada && <span className="agd-high"><i className="ti ti-flame" aria-hidden="true" />Alta</span>}
      </span>
    </Cuerpo>
    {(fecha || horaDe(tarea)) && <span className="agd-when">{fecha && <b>{fecha}</b>}{horaDe(tarea) && !tarea.completada && <small>{horaDe(tarea)}</small>}</span>}
  </li>
}

// Luna nueva, cuartos y llena: solo el día en que ocurren, para no llenar el mes de íconos.
const lunaPrincipal = fecha => {
  const cuarto = dias => Math.floor(moonPhase(new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias, 23, 59)).progress * 4) % 4
  const hoy = cuarto(0)
  return hoy !== cuarto(-1) ? MOON_PHASES[hoy * 2] : null
}

function Calendario({ tareas, hoy, fila, onNueva }) {
  const [elegido, setElegido] = useState(hoy)
  const mes = aFecha(elegido)
  const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1)
  const desplazamiento = (inicio.getDay() + 6) % 7
  const diasDelMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate()
  const dias = Array.from({ length:Math.ceil((desplazamiento + diasDelMes) / 7) * 7 }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), 1 - desplazamiento + i, 12))
  const porFecha = tareas.reduce((mapa, t) => { (mapa[t.fecha_programada] = mapa[t.fecha_programada] || []).push(t); return mapa }, {})
  const delDia = (porFecha[elegido] || []).slice().sort(porHora)
  const fase = moonPhase(aFecha(elegido))
  const irAMes = delta => {
    const primero = fechaLocal(new Date(mes.getFullYear(), mes.getMonth() + delta, 1, 12))
    setElegido(primero.slice(0, 7) === hoy.slice(0, 7) ? hoy : primero)
  }
  const nombreMes = mes.toLocaleDateString('es-PY', { month:'long', year:'numeric' })

  return <div className="agd-cal-layout">
    <section className="agd-cal agd-card" aria-label={`Calendario de ${nombreMes}`}>
      <div className="agd-cal__head">
        <button type="button" className="bl-icon-btn" onClick={() => irAMes(-1)} aria-label="Mes anterior"><i className="ti ti-chevron-left" aria-hidden="true" /></button>
        <h2>{nombreMes}</h2>
        <button type="button" className="bl-icon-btn" onClick={() => irAMes(1)} aria-label="Mes siguiente"><i className="ti ti-chevron-right" aria-hidden="true" /></button>
        {elegido !== hoy && <button type="button" className="agd-cal__today" onClick={() => setElegido(hoy)}>Hoy</button>}
      </div>
      <div className="agd-cal__week" aria-hidden="true">{['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(dia => <span key={dia}>{dia}</span>)}</div>
      <div className="agd-cal__grid">{dias.map(fecha => {
        const clave = fechaLocal(fecha)
        if (fecha.getMonth() !== mes.getMonth()) return <span key={clave} />
        const items = porFecha[clave] || []
        const luna = lunaPrincipal(fecha)
        const atrasado = clave < hoy && items.some(t => !t.completada)
        return <button type="button" key={clave} className={`agd-day ${clave === hoy ? 'is-today' : ''} ${clave === elegido ? 'is-selected' : ''} ${atrasado ? 'is-late' : ''}`} aria-pressed={clave === elegido} aria-label={`${diaCorto(clave)}: ${items.length} tarea${items.length === 1 ? '' : 's'}${luna ? `, ${luna.label}` : ''}`} onClick={() => setElegido(clave)}>
          <span className="agd-day__num">{fecha.getDate()}{luna && <em title={luna.label}>{luna.icon}</em>}</span>
          <span className="agd-day__dots">{items.slice(0, 3).map(t => <i key={t.id} data-tipo={TIPOS[t.tipo] ? t.tipo : 'otro'} className={t.completada ? 'is-done' : ''} />)}{items.length > 3 && <small>+{items.length - 3}</small>}</span>
        </button>
      })}</div>
      <p className="agd-cal__note">{MOON_PHASES.filter((_, i) => i % 2 === 0).map(f => `${f.icon} ${f.label}`).join(' · ')}. Referencia astronómica calculada; no es una recomendación agronómica.</p>
    </section>

    <section className="agd-group agd-cal__day" aria-live="polite">
      <h2>{aFecha(elegido).toLocaleDateString('es-PY', { weekday:'long', day:'numeric', month:'long' })}{delDia.length > 0 && <span>{delDia.length}</span>}</h2>
      <p>{fase.icon} {fase.label} · {Math.round(fase.fraction * 100)}% iluminada</p>
      <ul className="agd-card">
        {delDia.length ? delDia.map(t => fila(t, { sinFecha:true })) : <li className="agd-empty">No hay tareas este día.</li>}
        {onNueva && <li><button type="button" className="agd-more" onClick={() => onNueva(elegido)}><i className="ti ti-plus" aria-hidden="true" />Agregar tarea este día</button></li>}
      </ul>
    </section>
  </div>
}
