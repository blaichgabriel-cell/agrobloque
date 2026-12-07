import React, { useState, useEffect, useMemo, useRef } from 'react'
import { supabase } from '../lib/supabase'
import NotasPanel from '../components/NotasPanel'
import { descargarCsv } from '../lib/exporters'
import { registrarAuditoria } from '../lib/audit'
import { useCan } from '../lib/RoleContext'
import UnifiedFormModal, { ModalSection, ModalGrid, ModalField, ModalGroup, DateQuickField, ChoiceChips, BlockChips, resumenPie, fechaIso } from '../components/UnifiedFormModal'
import { useConfirmar } from '../components/ModalConfirm'
import { toast } from 'sonner'
import { useAccionNueva } from '../lib/useAccionNueva'

// Tipos que se eligen al cargar un costo a mano (valor guardado en `costos.tipo`).
const TIPOS_COSTO = [
  { key:'insumos',                label:'Insumos',                icon:'ti-seeding' },
  { key:'combustible',            label:'Combustible',            icon:'ti-flame' },
  { key:'herramientas',           label:'Herramientas',           icon:'ti-tool' },
  { key:'electricidad',           label:'Electricidad',           icon:'ti-bolt' },
  { key:'gastos_administrativos', label:'Gastos administrativos', icon:'ti-file-invoice' },
  { key:'otro',                   label:'Otro',                   icon:'ti-plus-circle' },
]

// Rubros del tablero: agrupan los costos manuales, los insumos consumidos y los jornales.
const RUBROS = [
  { key:'insumos',       label:'Insumos y plantines', icon:'ti-seeding' },
  { key:'abonos_base',   label:'Abono de base',        icon:'ti-garden-cart' },
  { key:'fertilizantes', label:'Fertilizantes',       icon:'ti-droplet' },
  { key:'agroquimicos',  label:'Agroquímicos',        icon:'ti-spray' },
  { key:'mano_obra',     label:'Mano de obra',        icon:'ti-users' },
  { key:'operativos',    label:'Operativos y otros',  icon:'ti-settings' },
]
const rubro = (key) => RUBROS.find(r => r.key === key) || RUBROS.find(r => r.key === 'operativos')
const rubroDeTipo = (tipo) => (tipo === 'insumos' ? 'insumos' : tipo === 'mano_obra' ? 'mano_obra' : 'operativos')
const rubroDeConsumo = (origen) => (/abono_base/.test(origen || '') ? 'abonos_base' : /fertiliz/.test(origen || '') ? 'fertilizantes' : /fumig/.test(origen || '') ? 'agroquimicos' : 'insumos')
const detalleDeConsumo = (origen) => (/abono_base/.test(origen || '') ? 'Abono de base del cultivo' : /fertiliz/.test(origen || '') ? 'Consumo en fertilización' : /fumig/.test(origen || '') ? 'Consumo en fumigación' : 'Consumo de inventario')

const PERIODOS = [['mes', 'Este mes'], ['trimestre', 'Últimos 3 meses'], ['total', 'Todo']]

const parsearGs = (v) => parseInt(String(v || '').replace(/\./g, ''), 10) || 0
const fmtGs = (n) => Math.round(Number(n) || 0).toLocaleString('es-PY')
// Montos chicos (por planta) conservan un decimal; el resto va entero, como se usa el guaraní.
const fmtGsFino = (n) => (Number(n) || 0).toLocaleString('es-PY', { maximumFractionDigits: Math.abs(n) < 10 ? 1 : 0 })
const pad = (n) => String(n).padStart(2, '0')
const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const desdePeriodo = (periodo) => {
  if (periodo === 'total') return '2020-01-01'
  const hoy = new Date()
  return isoLocal(new Date(hoy.getFullYear(), hoy.getMonth() - (periodo === 'trimestre' ? 2 : 0), 1))
}
const textoPeriodo = (periodo) => {
  if (periodo === 'total') return 'Todo el historial'
  const hoy = new Date()
  const mes = (d) => d.toLocaleDateString('es-PY', { month:'long' })
  if (periodo === 'mes') return `${mes(hoy)} ${hoy.getFullYear()}`
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1)
  return `${mes(inicio)} – ${mes(hoy)} ${hoy.getFullYear()}`
}
const fmtFecha = (iso) => {
  if (!iso) return '—'
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  const mismoAnio = d.getFullYear() === new Date().getFullYear()
  const mes = d.toLocaleDateString('es-PY', { month:'short' }).replace('.', '')
  return `${pad(d.getDate())} ${mes}${mismoAnio ? '' : ` ${String(d.getFullYear()).slice(2)}`}`
}
const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const plantasDe = (bloque) => Number(bloque?.plantaciones?.find(p => p.activa)?.cantidad_plantas) || 0
const POR_PAGINA = 40
// Cifra de una tarjeta: la letra se ajusta al ancho de la tarjeta según cuántos caracteres tiene (nunca se corta ni se sale).
const Monto = ({ valor, fino = false }) => {
  const texto = fino ? fmtGsFino(valor) : fmtGs(valor)
  return <><small>Gs.</small><span className="cost-num" style={{ '--n': texto.length + 2 }}>{texto}</span></>
}

export default function Costos({ campoActivo, isGuest = false }) {
  const can = useCan('costos')
  const [pedir, dialogoConfirmar] = useConfirmar()
  const [campos, setCampos] = useState([])
  const [campoSel, setCampoSel] = useState(null)
  const [bloques, setBloques] = useState([])
  const [jornales, setJornales] = useState(0)
  const [consumos, setConsumos] = useState([])
  const [costosManuales, setCostosManuales] = useState([])
  const [comprasInsumos, setComprasInsumos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ tipo:'insumos', descripcion:'', monto:'', fecha: fechaIso(0), bloque_id:'', plantacion_id:'' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [periodo, setPeriodo] = useState('mes')
  const [bloqueFiltro, setBloqueFiltro] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [visibles, setVisibles] = useState(POR_PAGINA)
  const pedido = useRef(0)

  useEffect(() => { fetchCampos() }, [])
  useEffect(() => { if (campoActivo) setCampoSel(campoActivo) }, [campoActivo])
  useEffect(() => { setBloqueFiltro('') }, [campoSel?.id])
  useEffect(() => { if (campoSel) { fetchBloques(); fetchCostos() } }, [campoSel, periodo])
  useEffect(() => { setVisibles(POR_PAGINA) }, [periodo, bloqueFiltro, busqueda, campoSel?.id])
  // El «+» de la barra inferior llega con ?nuevo=1; la ficha de un bloque, con ?nuevo=1&bloque=…&plantacion=… (ya elegidos).
  useAccionNueva(() => {
    const params = new URLSearchParams(window.location.search)
    setError('')
    setForm({ ...formVacio(), bloque_id:params.get('bloque') || '', plantacion_id:params.get('plantacion') || '' })
    setModal(true)
  }, { permitido: can.create || can.edit, listo: Boolean(campoSel) })

  const fetchCampos = async () => {
    const { data } = await supabase.from('campos').select('*').order('nombre')
    const lista = data || []
    setCampos(lista)
    if (!campoSel && lista.length > 0) {
      const campoGuardado = typeof window !== 'undefined' ? window.localStorage.getItem('agrobloque-campo-activo') : null
      setCampoSel(campoActivo || lista.find(c => c.id === campoGuardado) || lista[0])
    }
    if (!lista.length) setCargando(false)
  }

  const fetchBloques = async () => {
    const { data } = await supabase.from('bloques').select('*, plantaciones(id, activa, fecha_siembra, cantidad_plantas, cultivos(nombre))').eq('campo_id', campoSel.id).order('codigo')
    setBloques(data || [])
  }

  const formVacio = () => ({ tipo:'insumos', descripcion:'', monto:'', fecha: fechaIso(0), bloque_id:'', plantacion_id:'' })

  const abrirNuevo = () => {
    setError('')
    setForm({ ...formVacio(), bloque_id: bloqueFiltro, plantacion_id: bloques.find(b => b.id === bloqueFiltro)?.plantaciones?.find(p => p.activa)?.id || '' })
    setModal(true)
  }

  const abrirEditar = (costo) => {
    setError('')
    setForm({
      id: costo.id,
      tipo: costo.tipo || 'insumos',
      descripcion: costo.descripcion || '',
      monto: costo.monto ? fmtGs(costo.monto) : '',
      fecha: costo.fecha || fechaIso(0),
      bloque_id: costo.bloque_id || '',
      plantacion_id: costo.plantacion_id || '',
    })
    setModal(true)
  }

  const cerrarModal = () => {
    setModal(false)
    setForm(formVacio())
  }

  const fetchCostos = async () => {
    const id = ++pedido.current
    const campoId = campoSel.id
    const desde = desdePeriodo(periodo)
    setCargando(true)
    // Insumos consumidos en fumigaciones y fertilizaciones, con el producto y el bloque para el libro.
    let { data: consumosData, error: consumosError } = await supabase.from('consumos_valorizados')
      .select('id, fecha, costo_total, anulado, origen_tipo, bloque_id, bloques(campo_id, codigo), productos(nombre)').gte('fecha', desde)
    if (consumosError) ({ data: consumosData } = await supabase.from('consumos_valorizados').select('fecha, costo_total, anulado, bloques(campo_id)').gte('fecha', desde))
    let totalJornales = 0
    if (!isGuest) {
      // La función devuelve solo la suma de jornales por campo, sin lo que cobra cada persona (la tabla
      // asistencia es solo para administradores). Si la función aún no existe en la base, se lee la tabla.
      const { data: jornalesData, error: jornalesError } = await supabase.rpc('jornales_por_campo', { p_desde: desde })
      if (!jornalesError) {
        totalJornales = Number(jornalesData?.find(j => j.campo_id === campoId)?.total) || 0
      } else {
        const { data: asist } = await supabase.from('asistencia').select('monto, operarios(campo_id)').gte('fecha', desde)
        asist?.forEach(a => { if (a.operarios?.campo_id === campoId) totalJornales += Number(a.monto) || 0 })
      }
    }
    const { data: manuales } = await supabase.from('costos')
      .select('*, bloques(codigo), plantaciones(id, cultivos(nombre))').eq('campo_id', campoId).eq('anulada', false).gte('fecha', desde).order('fecha', { ascending: false })
    // Las compras de inventario se guardan sin campo (el stock es de toda la empresa), por eso no entran en el filtro por campo de arriba.
    const { data: compras } = await supabase.from('costos')
      .select('id, fecha, monto, descripcion').eq('origen_tipo', 'compra_inventario').eq('anulada', false).gte('fecha', desde).order('fecha', { ascending: false })
    if (id !== pedido.current) return // llegó una respuesta vieja (se cambió de campo o de período en el medio)
    setConsumos((consumosData || []).filter(c => !c.anulado && c.bloques?.campo_id === campoId))
    setJornales(totalJornales)
    setCostosManuales(manuales || [])
    setComprasInsumos(compras || [])
    setCargando(false)
  }

  const guardar = async () => {
    if (!parsearGs(form.monto) || !form.fecha) { setError('Cargá el monto y la fecha del costo.'); return }
    setSaving(true); setError('')
    const payload = {
      tipo: form.tipo, descripcion: form.descripcion || null,
      monto: parsearGs(form.monto), fecha: form.fecha,
      campo_id: campoSel?.id || null, bloque_id: form.bloque_id || null, plantacion_id:form.plantacion_id || null
    }
    const { error:guardarError } = form.id
      ? await supabase.from('costos').update(payload).eq('id', form.id)
      : await supabase.from('costos').insert(payload)
    if (guardarError) { setError(`No se pudo guardar el costo: ${guardarError.message || 'revisá la conexión.'}`); setSaving(false); return }
    await registrarAuditoria({
      accion: form.id ? 'Edito costo manual' : 'Registro costo manual',
      modulo: 'Costos',
      tabla: 'costos',
      registroId: form.id || '',
      detalle: `${payload.descripcion || payload.tipo} - Gs. ${payload.monto}`,
    })
    await fetchCostos(); setSaving(false); cerrarModal()
    toast.success(form.id ? 'Costo actualizado' : 'Costo registrado', { description: `${payload.descripcion || TIPOS_COSTO.find(t => t.key === payload.tipo)?.label || ''} · Gs. ${fmtGs(payload.monto)}` })
  }

  const eliminar = async (costo) => {
    const nombre = costo.descripcion || TIPOS_COSTO.find(t => t.key === costo.tipo)?.label || 'Costo'
    if (!(await pedir({ titulo:'¿Anular este costo?', mensaje:`${nombre} · Gs. ${fmtGs(costo.monto)}. Deja de sumar en los totales y queda en el historial como anulado.`, textoBoton:'Anular costo', tono:'peligro' }))) return
    setError('')
    const { error:anularError } = await supabase.from('costos').update({ anulada:true, anulada_at:new Date().toISOString() }).eq('id', costo.id)
    if (anularError) { setError(`No se pudo anular el costo: ${anularError.message || 'revisá la conexión.'}`); return }
    await registrarAuditoria({ accion:'Anulo costo manual', modulo:'Costos', tabla:'costos', registroId:costo.id })
    toast.success('Costo anulado', { description:`${nombre} · Gs. ${fmtGs(costo.monto)}` })
    fetchCostos()
  }

  const cultivoActivoDe = (bloque) => bloque?.plantaciones?.find(p => p.activa)?.cultivos?.nombre || ''
  const elegirBloque = (id) => {
    const bloque = bloques.find(b => b.id === id)
    setForm(f => ({ ...f, bloque_id: id, plantacion_id: bloque?.plantaciones?.find(p => p.activa)?.id || '' }))
  }

  // Libro: costos cargados a mano + insumos consumidos, del más nuevo al más viejo.
  const libro = useMemo(() => {
    const manuales = costosManuales.map(c => {
      const tipo = TIPOS_COSTO.find(t => t.key === c.tipo)
      return {
        id: `m-${c.id}`, fecha: c.fecha, concepto: c.descripcion || tipo?.label || 'Costo',
        detalle: [tipo?.label || c.tipo, c.plantaciones?.cultivos?.nombre].filter(Boolean).join(' · '),
        rubro: rubroDeTipo(c.tipo), bloqueId: c.bloque_id || '', bloque: c.bloques?.codigo || '', monto: Number(c.monto) || 0, costo: c,
      }
    })
    const automaticos = consumos.map((c, i) => ({
      id: `c-${c.id || i}`, fecha: c.fecha, concepto: c.productos?.nombre || 'Insumo consumido', detalle: detalleDeConsumo(c.origen_tipo),
      rubro: rubroDeConsumo(c.origen_tipo), bloqueId: c.bloque_id || '', bloque: c.bloques?.codigo || '', monto: Number(c.costo_total) || 0, auto: true,
    }))
    return [...manuales, ...automaticos].sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
  }, [costosManuales, consumos])

  const bloqueSel = bloques.find(b => b.id === bloqueFiltro) || null
  const filas = useMemo(() => (bloqueFiltro ? libro.filter(f => f.bloqueId === bloqueFiltro) : libro), [libro, bloqueFiltro])
  // Los jornales se cargan por campo: solo entran cuando se mira el campo entero.
  const jornalesVisibles = !isGuest && !bloqueFiltro ? jornales : 0

  const porRubro = useMemo(() => {
    const suma = Object.fromEntries(RUBROS.map(r => [r.key, 0]))
    filas.forEach(f => { suma[f.rubro] += f.monto })
    suma.mano_obra += jornalesVisibles
    return suma
  }, [filas, jornalesVisibles])

  const total = RUBROS.reduce((s, r) => s + porRubro[r.key], 0)
  const distribucion = RUBROS.map(r => ({ ...r, monto: porRubro[r.key], pct: total > 0 ? (porRubro[r.key] / total) * 100 : 0 }))
    .filter(r => r.monto > 0).sort((a, b) => b.monto - a.monto)
  const mayor = distribucion[0] || null
  const totalRegistros = filas.reduce((s, f) => s + f.monto, 0)
  const promedio = filas.length ? totalRegistros / filas.length : 0
  const plantas = bloqueSel ? plantasDe(bloqueSel) : bloques.reduce((s, b) => s + plantasDe(b), 0)
  const porPlanta = plantas > 0 ? total / plantas : 0
  const porBloque = bloques.length ? total / bloques.length : 0
  const totalCompras = comprasInsumos.reduce((s, c) => s + Number(c.monto), 0)

  const libroFiltrado = useMemo(() => {
    const q = normalizar(busqueda.trim())
    if (!q) return filas
    return filas.filter(f => normalizar(`${f.concepto} ${f.detalle} ${rubro(f.rubro).label} ${f.bloque} ${fmtGs(f.monto)} ${f.fecha}`).includes(q))
  }, [filas, busqueda])
  const libroVisible = libroFiltrado.slice(0, visibles)
  const puedeTocar = (f) => !f.auto && !isGuest && (can.edit || can.delete)

  const exportarCostos = () => {
    const rows = libroFiltrado.map(f => ({
      Fecha: f.fecha,
      Concepto: f.concepto,
      Detalle: f.detalle,
      Rubro: rubro(f.rubro).label,
      Bloque: f.bloque,
      Origen: f.auto ? 'Automático' : 'Manual',
      Monto: f.monto,
    }))
    descargarCsv('costos', ['Fecha', 'Concepto', 'Detalle', 'Rubro', 'Bloque', 'Origen', 'Monto'], rows)
  }

  const acciones = (fila) => (
    <span className="cost-actions">
      {can.edit && <button type="button" className="cost-icon-btn" aria-label={`Editar ${fila.concepto}`} title="Editar" onClick={() => abrirEditar(fila.costo)}><i className="ti ti-pencil" aria-hidden="true" /></button>}
      {can.delete && <button type="button" className="cost-icon-btn cost-icon-btn--danger" aria-label={`Anular ${fila.concepto}`} title="Anular" onClick={() => eliminar(fila.costo)}><i className="ti ti-trash" aria-hidden="true" /></button>}
    </span>
  )

  return (
    <div className="ag-page bl-module-page cost-page" data-tone="finanzas">
      <header className="bl-page-head">
        <div className="bl-page-title">
          <span className="bl-page-icon" aria-hidden="true"><i className="ti ti-receipt-2" /></span>
          <div><small>Gastos de producción</small><h1 className="ag-page-title">Costos</h1></div>
        </div>
        <div className="cost-head-actions">
          <button type="button" className="cost-ghost-btn" onClick={exportarCostos} disabled={!libroFiltrado.length}><i className="ti ti-download" aria-hidden="true" /><span>Exportar</span></button>
          {!isGuest && can.create && <button type="button" className="ag-primary cost-primary" onClick={abrirNuevo}><i className="ti ti-plus" aria-hidden="true" />Registrar costo</button>}
        </div>
      </header>

      {error && <div className="ag-feedback ag-feedback-error" role="alert">{error}</div>}

      <div className="cost-filters" role="search">
        <div className="cost-segmented" role="radiogroup" aria-label="Período" style={{ '--i': Math.max(0, PERIODOS.findIndex(([k]) => k === periodo)) }}>
          {PERIODOS.map(([k, v]) => (
            <button type="button" key={k} role="radio" aria-checked={periodo === k} className={periodo === k ? 'is-active' : ''} onClick={() => setPeriodo(k)}>{v}</button>
          ))}
        </div>
        <div className="cost-selects">
          {campos.length > 1 && (
            <label className="cost-select">
              <i className="ti ti-map-2" aria-hidden="true" />
              <span className="ag-sr-only">Campo</span>
              <select value={campoSel?.id || ''} onChange={e => setCampoSel(campos.find(c => c.id === e.target.value) || null)}>
                {campos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>
          )}
          <label className="cost-select">
            <i className="ti ti-layout-grid" aria-hidden="true" />
            <span className="ag-sr-only">Bloque</span>
            <select value={bloqueFiltro} onChange={e => setBloqueFiltro(e.target.value)}>
              <option value="">Todos los bloques</option>
              {bloques.map(b => <option key={b.id} value={b.id}>Bloque {b.codigo}{cultivoActivoDe(b) ? ` · ${cultivoActivoDe(b)}` : ''}</option>)}
            </select>
          </label>
          <label className="cost-search">
            <i className="ti ti-search" aria-hidden="true" />
            <span className="ag-sr-only">Buscar en el libro de costos</span>
            <input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar concepto, bloque o monto" enterKeyHint="search" />
          </label>
        </div>
      </div>

      <section className={`cost-bento${cargando ? ' is-loading' : ''}`} aria-label="Resumen de costos" aria-busy={cargando || undefined}>
        <article className="cost-kpi cost-kpi--hero">
          <span className="cost-kpi__label">Costo total acumulado</span>
          <strong className="cost-kpi__value"><Monto valor={total} /></strong>
          <span className="cost-kpi__meta">
            <span className="cost-kpi__period">{textoPeriodo(periodo)}</span>
            <span>{campoSel?.nombre || 'Sin campo'} · {bloqueSel ? `Bloque ${bloqueSel.codigo}` : 'Todos los bloques'}</span>
          </span>
          {jornalesVisibles > 0 && <span className="cost-kpi__note">Incluye Gs. <b>{fmtGs(jornalesVisibles)}</b> de jornales</span>}
          {bloqueFiltro && !isGuest && jornales > 0 && <span className="cost-kpi__note">Sin jornales: se cargan por campo, no por bloque</span>}
        </article>

        <article className="cost-kpi">
          <span className="cost-kpi__icon" data-rubro="bloque" aria-hidden="true"><i className="ti ti-layout-grid" /></span>
          <span className="cost-kpi__label">{bloqueSel ? 'Costo por planta' : 'Costo por bloque'}</span>
          {bloqueSel
            ? <strong className="cost-kpi__value cost-kpi__value--md">{plantas > 0 ? <Monto valor={porPlanta} fino /> : '—'}</strong>
            : <strong className="cost-kpi__value cost-kpi__value--md">{bloques.length ? <Monto valor={porBloque} /> : '—'}</strong>}
          <span className="cost-kpi__sub">
            {bloqueSel
              ? (plantas > 0 ? <><b>{plantas.toLocaleString('es-PY')}</b> plantas en el ciclo activo</> : 'El bloque no tiene plantas cargadas')
              : (plantas > 0 ? <><span className="cost-nowrap">Gs. <b>{fmtGsFino(porPlanta)}</b> por planta</span><span className="cost-nowrap">· <b>{bloques.length}</b> bloques</span></> : bloques.length ? <>Promedio entre <b>{bloques.length}</b> bloques</> : 'El campo no tiene bloques cargados')}
          </span>
        </article>

        <article className="cost-kpi">
          <span className="cost-kpi__icon" data-rubro={mayor?.key || 'neutral'} aria-hidden="true"><i className={`ti ${mayor?.icon || 'ti-chart-pie'}`} /></span>
          <span className="cost-kpi__label">Mayor rubro de gasto</span>
          {mayor ? <>
            <strong className="cost-kpi__rubro">{mayor.label}</strong>
            <span className="cost-kpi__sub"><span className="cost-badge" data-rubro={mayor.key}>{mayor.pct < 1 ? '<1' : Math.round(mayor.pct)}%</span><span className="cost-nowrap">Gs. <b>{fmtGs(mayor.monto)}</b></span></span>
          </> : <><strong className="cost-kpi__rubro is-empty">Sin gastos</strong><span className="cost-kpi__sub">Todavía no hay costos en este período</span></>}
        </article>

        <article className="cost-kpi cost-kpi--wide">
          <span className="cost-kpi__icon" data-rubro="neutral" aria-hidden="true"><i className="ti ti-receipt" /></span>
          <div className="cost-kpi__pair">
            <div>
              <span className="cost-kpi__label">Registros</span>
              <strong className="cost-kpi__value cost-kpi__value--md">{filas.length.toLocaleString('es-PY')}</strong>
              <span className="cost-kpi__sub">{costosManuales.filter(c => !bloqueFiltro || c.bloque_id === bloqueFiltro).length.toLocaleString('es-PY')} manuales · {filas.filter(f => f.auto).length.toLocaleString('es-PY')} automáticos</span>
            </div>
            <div>
              <span className="cost-kpi__label">Promedio por gasto</span>
              <strong className="cost-kpi__value cost-kpi__value--md">{filas.length ? <Monto valor={promedio} /> : '—'}</strong>
              <span className="cost-kpi__sub">Sin contar jornales</span>
            </div>
          </div>
        </article>
      </section>

      <section className="cost-card cost-dist" aria-labelledby="cost-dist-titulo">
        <header className="cost-card__head">
          <h2 id="cost-dist-titulo">Distribución de costos</h2>
          <span className="cost-card__meta">Gs. <b>{fmtGs(total)}</b></span>
        </header>
        {total > 0 ? <>
          <div className="cost-stack" role="img" aria-label={distribucion.map(d => `${d.label} ${Math.round(d.pct)}%`).join(', ')}>
            {distribucion.map(d => <span key={d.key} data-rubro={d.key} style={{ '--w': `${d.pct}%` }} />)}
          </div>
          <ul className="cost-legend">
            {distribucion.map(d => (
              <li key={d.key} data-rubro={d.key}>
                <span className="cost-legend__dot" aria-hidden="true" />
                <span className="cost-legend__name">{d.label}</span>
                <span className="cost-legend__bar" aria-hidden="true"><b style={{ '--w': `${d.pct}%` }} /></span>
                <span className="cost-legend__pct">{d.pct < 1 ? '<1' : Math.round(d.pct)}%</span>
                <span className="cost-legend__amount">Gs. {fmtGs(d.monto)}</span>
              </li>
            ))}
          </ul>
        </> : <p className="cost-empty-line">{cargando ? 'Cargando costos…' : 'Sin costos en este período. Cuando registres gastos, acá vas a ver en qué se va el dinero.'}</p>}
      </section>

      <section className="cost-card cost-ledger" aria-labelledby="cost-libro-titulo">
        <header className="cost-card__head">
          <h2 id="cost-libro-titulo">Libro de costos</h2>
          <span className="cost-card__meta"><b>{libroFiltrado.length.toLocaleString('es-PY')}</b> {libroFiltrado.length === 1 ? 'registro' : 'registros'}</span>
        </header>

        {libroFiltrado.length === 0 ? (
          <div className="cost-empty">
            <span className="cost-empty__icon" aria-hidden="true"><i className={`ti ${busqueda ? 'ti-search-off' : 'ti-receipt-off'}`} /></span>
            <strong>{busqueda ? 'Nada coincide con la búsqueda' : cargando ? 'Cargando costos…' : 'Sin costos en este período'}</strong>
            <p>{busqueda ? `No hay costos con «${busqueda}». Probá con otra palabra o cambiá el período.` : 'Los insumos usados en fumigaciones y fertilizaciones aparecen solos; el resto se carga con «Registrar costo».'}</p>
            {!busqueda && !cargando && !isGuest && can.create && <button type="button" className="ag-primary cost-primary" onClick={abrirNuevo}><i className="ti ti-plus" aria-hidden="true" />Registrar costo</button>}
          </div>
        ) : <>
          <div className="cost-table-wrap">
            <table className="apple-table cost-table">
              <thead>
                <tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Categoría</th><th scope="col">Bloque</th><th scope="col" className="is-num">Monto</th><th scope="col" className="is-actions"><span className="ag-sr-only">Acciones</span></th></tr>
              </thead>
              <tbody>
                {libroVisible.map(f => (
                  <tr key={f.id}>
                    <td className="cost-date">{fmtFecha(f.fecha)}</td>
                    <td className="cost-concept"><strong>{f.concepto}</strong><small>{f.detalle}</small></td>
                    <td><span className="cost-badge" data-rubro={f.rubro}>{rubro(f.rubro).label}</span></td>
                    <td>{f.bloque ? <span className="cost-chip">{f.bloque}</span> : <span className="cost-muted">Campo</span>}</td>
                    <td className="is-num cost-amount">Gs. {fmtGs(f.monto)}</td>
                    <td className="is-actions">{puedeTocar(f) ? acciones(f) : f.auto ? <span className="cost-auto" title="Viene de fumigaciones o fertilizaciones"><i className="ti ti-bolt" aria-hidden="true" />Auto</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="cost-cards">
            {libroVisible.map(f => (
              <li className="mobile-record-card" key={f.id} data-rubro={f.rubro}>
                <div className="mobile-record-card__top">
                  <span className="mobile-record-card__title"><strong>{f.concepto}</strong><small>{f.detalle}</small></span>
                  <span className="cost-amount">Gs. {fmtGs(f.monto)}</span>
                </div>
                <div className="mobile-record-card__bottom">
                  <span className="cost-date">{fmtFecha(f.fecha)}</span>
                  <span className="cost-badge" data-rubro={f.rubro}>{rubro(f.rubro).label}</span>
                  {f.bloque && <span className="cost-chip">{f.bloque}</span>}
                  {puedeTocar(f) ? acciones(f) : f.auto ? <span className="cost-auto"><i className="ti ti-bolt" aria-hidden="true" />Auto</span> : null}
                </div>
              </li>
            ))}
          </ul>

          {libroFiltrado.length > visibles && (
            <button type="button" className="cost-more" onClick={() => setVisibles(v => v + POR_PAGINA)}>
              Mostrar {Math.min(POR_PAGINA, libroFiltrado.length - visibles)} más{libroFiltrado.length - visibles > POR_PAGINA && <span>de {(libroFiltrado.length - visibles).toLocaleString('es-PY')} restantes</span>}
            </button>
          )}
          {jornalesVisibles > 0 && <p className="cost-footnote"><i className="ti ti-users" aria-hidden="true" />Los jornales (Gs. <b>{fmtGs(jornalesVisibles)}</b>) salen de Asistencia y se suman al total sin listarse uno por uno.</p>}
        </>}
      </section>

      {comprasInsumos.length > 0 && (
        <section className="cost-card cost-buys" aria-labelledby="cost-compras-titulo">
          <header className="cost-card__head">
            <h2 id="cost-compras-titulo">Compras de insumos</h2>
            <span className="cost-card__meta">Gs. <b>{fmtGs(totalCompras)}</b></span>
          </header>
          <p className="cost-buys__note">Compras de toda la empresa: el inventario no se divide por campo. Es dinero que salió, pero no suma al total de arriba porque el insumo ya entra cuando se consume. Para anular una compra, hacerlo desde Inventario.</p>
          <ul className="cost-buys__list">
            {comprasInsumos.map(c => (
              <li key={c.id}>
                <span className="cost-date">{fmtFecha(c.fecha)}</span>
                <span className="cost-buys__name">{c.descripcion || 'Compra de insumos'}</span>
                <span className="cost-amount">Gs. {fmtGs(c.monto)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <NotasPanel modulo="costos" titulo="Bloc de notas de costos" />

      <UnifiedFormModal
        open={modal}
        tone="finanzas"
        icon="ti-cash-banknote"
        eyebrow={form.id ? 'Editar costo' : 'Gastos'}
        title={form.id ? 'Editar costo' : 'Nuevo costo'}
        label={form.id ? 'Editar costo' : 'Nuevo costo'}
        busy={saving}
        onClose={cerrarModal}
        onSubmit={guardar}
        submitLabel={form.id ? 'Guardar cambios' : 'Guardar costo'}
        error={modal ? error : ''}
        summary={resumenPie([
          { solo: TIPOS_COSTO.find(t => t.key === form.tipo)?.label || '' },
          { solo: parsearGs(form.monto) > 0 ? `Gs. ${fmtGs(parsearGs(form.monto))}` : '' },
          { solo: bloques.find(b => b.id === form.bloque_id)?.codigo ? `Bloque ${bloques.find(b => b.id === form.bloque_id).codigo}` : '' },
        ]) || 'Tipo y monto del gasto'}
      >{() => <>
        <ModalSection title="Gasto" icon="ti-cash-banknote">
          <ModalGroup label="Tipo">
            <ChoiceChips wrap label="Tipo de costo" value={form.tipo} onChange={tipo => setForm(f => ({ ...f, tipo }))} options={TIPOS_COSTO.map(t => ({ value:t.key, label:t.label, icon:t.icon }))} />
          </ModalGroup>
          <ModalGrid>
            <ModalField label="Monto (Gs.) *"><input className="apple-control apple-control--num" data-autofocus type="text" inputMode="numeric" value={form.monto} onWheel={e => e.currentTarget.blur()} onChange={e => { const r = e.target.value.replace(/[^0-9]/g, ''); setForm(f => ({ ...f, monto:r ? parseInt(r, 10).toLocaleString('es-PY') : '' })) }} placeholder="Ej: 150.000" /></ModalField>
            <DateQuickField label="Fecha" required value={form.fecha} onChange={fecha => setForm(f => ({ ...f, fecha }))} />
          </ModalGrid>
          <ModalField label="Descripción"><input className="apple-control" type="text" value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion:e.target.value }))} placeholder="Ej: Compra de plantines (opcional)" /></ModalField>
        </ModalSection>

        <ModalSection title="Bloque (opcional)" icon="ti-layout-grid" collapsible defaultOpen={Boolean(form.bloque_id)} badge={form.bloque_id ? '' : 'asignar a un bloque'}>
          <BlockChips single required={false} label="Bloque" bloques={bloques} seleccionados={form.bloque_id ? [form.bloque_id] : []} cultivoDe={cultivoActivoDe} vacio="Este campo no tiene bloques cargados." onToggle={id => elegirBloque(id === form.bloque_id ? '' : id)} />
          {form.bloque_id && (
            <ModalField label="Plantación">
              <select className="apple-control" value={form.plantacion_id} onChange={e => setForm(f => ({ ...f, plantacion_id:e.target.value }))}>
                <option value="">Sin plantación específica</option>
                {(bloques.find(b => b.id === form.bloque_id)?.plantaciones || []).map(p => <option key={p.id} value={p.id}>{p.cultivos?.nombre || 'Cultivo'} · {p.fecha_siembra}{p.activa ? ' · activa' : ''}</option>)}
              </select>
            </ModalField>
          )}
        </ModalSection>
      </>}</UnifiedFormModal>
      {dialogoConfirmar}
    </div>
  )
}
