'use client'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  MapPin,
  Bell, CalendarPlus, Check, CheckCircle2, Circle, Copy, FileText, GraduationCap, Loader2,
  LogOut, Target, UserPlus, Users, Video, ListChecks, Compass,
} from 'lucide-react'
import FirmarContrato from '@/components/equipo/FirmarContrato'
import { config, domicilioEmpresa } from '@/lib/config'
import {
  ESTADO_AGENTE_LABEL, FORMACION_PASOS, NOSOTROS, TIPO_TAREA_LABEL,
  type Aviso, type ClienteAgente, type EstadoAgente, type Reunion, type Tarea,
} from '@/lib/equipo'

type Datos = {
  agente: {
    id: string; nombre: string; email: string; telefono: string; zona: string | null; estado: EstadoAgente
    autonomo: boolean; mentor: string | null; formacion: Record<string, string>; created_at: string; le_trajo: string
    dni: string; domicilio: string
  }
  contrato: { firmado_agente_at: string | null; firmado_g360_at: string | null; firmante_g360: string | null } | null
  tareas: Tarea[]; avisos: Aviso[]; reuniones: Reunion[]; clientes: ClienteAgente[]
  referidos: { nombre: string; estado: EstadoAgente }[]
  objetivos: { id: string; label: string; meta: number; hecho: number }[]
  enlace_referido: string
}

const card = 'rounded-2xl bg-[#161D26] border border-white/5 p-5 sm:p-6'
const input = 'w-full rounded-lg bg-[#0F1419] border border-white/10 px-3 py-2.5 text-white placeholder-white/30 focus:outline-none focus:border-[#C9A84C]/60'
const fecha = (iso: string, conHora = true) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short', ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}) })

function Titulo({ icono: I, children }: { icono: any; children: React.ReactNode }) {
  return <h2 className="flex items-center gap-2 text-lg text-white font-semibold mb-4"><I size={18} className="text-[#C9A84C]" />{children}</h2>
}

function calendarioGoogle(r: Reunion) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const ini = new Date(r.fecha)
  const fin = new Date(ini.getTime() + r.duracion_min * 60000)
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: `GROUP 360 · ${r.titulo}`, dates: `${f(ini)}/${f(fin)}`,
    details: [r.descripcion, r.meet_url && `Google Meet: ${r.meet_url}`].filter(Boolean).join('\n\n'),
    ...(r.meet_url ? { location: r.meet_url } : {}),
  })
  return `https://calendar.google.com/calendar/render?${p}`
}

function Portal() {
  const errorEnlace = useSearchParams().get('e') === 'enlace'
  const [d, setD] = useState<Datos | null>(null)
  const [sinSesion, setSinSesion] = useState(false)
  const [resultado, setResultado] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const [cliente, setCliente] = useState({ nombre: '', telefono: '', tipo: 'comprador', zona: '', notas: '' })
  const [msgCliente, setMsgCliente] = useState('')
  const [copiado, setCopiado] = useState(false)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/equipo/portal', { cache: 'no-store' })
    if (r.status === 401) { setSinSesion(true); return }
    if (r.ok) setD(await r.json())
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const marcarTarea = async (t: Tarea, hecha: boolean) => {
    setGuardando(t.id)
    await fetch('/api/equipo/portal', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tarea_id: t.id, estado: hecha ? 'hecha' : 'pendiente', resultado: resultado[t.id] || t.resultado || '' }),
    })
    await cargar()
    setGuardando(null)
  }

  const marcarPaso = async (paso: string, hecho: boolean) => {
    setGuardando(paso)
    await fetch('/api/equipo/portal', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paso, hecho }),
    })
    await cargar()
    setGuardando(null)
  }

  const subirCliente = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsgCliente('')
    setGuardando('cliente')
    const r = await fetch('/api/equipo/portal/clientes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cliente),
    })
    const j = await r.json().catch(() => ({}))
    setGuardando(null)
    if (!r.ok) { setMsgCliente(j.error || 'No se pudo guardar'); return }
    setCliente({ nombre: '', telefono: '', tipo: 'comprador', zona: '', notas: '' })
    setMsgCliente('✅ Cliente guardado. José Luis ya está avisado.')
    cargar()
  }

  const salir = async () => {
    await fetch('/api/equipo/portal', { method: 'DELETE' })
    setD(null); setSinSesion(true)
  }

  if (sinSesion) {
    return (
      <div className={`${card} text-center py-14`}>
        <p className="text-white text-lg">{errorEnlace ? 'Este enlace ya no es válido.' : 'Entra con tu enlace personal.'}</p>
        <p className="text-[#8B96A5] mt-3 max-w-sm mx-auto">
          Abre el botón <b className="text-white">«Abrir mi portal»</b> del WhatsApp que te envió GROUP 360. Si no lo encuentras, pídeselo a José Luis.
        </p>
      </div>
    )
  }
  if (!d) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-[#C9A84C]" /></div>

  const a = d.agente
  const pendientes = d.tareas.filter(t => t.estado === 'pendiente')
  const hechas = d.tareas.filter(t => t.estado === 'hecha').slice(0, 5)
  const pasosHechos = FORMACION_PASOS.filter(p => a.formacion[p.id]).length

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className={`${card} flex flex-wrap items-center gap-4`}>
        <div className="flex-1 min-w-[200px]">
          <p className="text-[#8B96A5] text-sm">Portal del agente</p>
          <h1 className="text-2xl text-white font-semibold">Hola, {a.nombre.split(' ')[0]} 👋</h1>
          <p className="text-sm text-[#8B96A5] mt-1">
            {ESTADO_AGENTE_LABEL[a.estado]}{a.mentor ? ` · Mentor: ${a.mentor}` : ''} · Te trajo: {a.le_trajo}
          </p>
        </div>
        <button onClick={salir} className="flex items-center gap-1.5 text-sm text-[#8B96A5] hover:text-white"><LogOut size={15} /> Salir</button>
      </div>

      {/* Contrato: arriba del todo mientras no esté firmado */}
      <section className={`${card} ${!d.contrato?.firmado_agente_at ? 'ring-1 ring-[#C9A84C]/50' : ''}`}>
        <Titulo icono={FileText}>Mi contrato</Titulo>
        <FirmarContrato agente={{ nombre: a.nombre, dni: a.dni, domicilio: a.domicilio }} contrato={d.contrato} onFirmado={cargar} />
      </section>

      {/* Avisos */}
      {d.avisos.length > 0 && (
        <section className={card}>
          <Titulo icono={Bell}>Avisos</Titulo>
          <div className="space-y-3">
            {d.avisos.slice(0, 5).map(v => (
              <div key={v.id} className="border-l-2 border-[#C9A84C] pl-3">
                <p className="text-white font-medium">{v.titulo}</p>
                {v.mensaje && <p className="text-sm text-[#8B96A5] whitespace-pre-line mt-0.5">{v.mensaje}</p>}
                <p className="text-xs text-white/30 mt-1">{v.creado_por} · {fecha(v.created_at)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Reuniones */}
      <section className={card}>
        <Titulo icono={Video}>Próximas reuniones</Titulo>
        {d.reuniones.length === 0 && <p className="text-sm text-[#8B96A5]">No hay reuniones programadas.</p>}
        <div className="space-y-3">
          {d.reuniones.map(r => (
            <div key={r.id} className="rounded-xl bg-[#0F1419] border border-white/5 p-4">
              <p className="text-white font-medium">{r.titulo}</p>
              <p className="text-sm text-[#C9A84C] mt-0.5 capitalize">{fecha(r.fecha)} · {r.duracion_min} min</p>
              {r.descripcion && <p className="text-sm text-[#8B96A5] mt-1 whitespace-pre-line">{r.descripcion}</p>}
              <div className="flex flex-wrap gap-2 mt-3">
                {r.meet_url && (
                  <a href={r.meet_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm rounded-lg bg-[#1FA67A] text-white px-3 py-2 font-medium">
                    <Video size={15} /> Unirme por Meet
                  </a>
                )}
                <a href={calendarioGoogle(r)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm rounded-lg border border-white/10 text-white px-3 py-2">
                  <CalendarPlus size={15} /> Añadir a mi calendario
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tareas */}
      <section className={card}>
        <Titulo icono={ListChecks}>Mis tareas {pendientes.length > 0 && <span className="text-sm text-[#C9A84C]">({pendientes.length})</span>}</Titulo>
        {pendientes.length === 0 && <p className="text-sm text-[#8B96A5]">No tienes tareas pendientes. 🎉</p>}
        <div className="space-y-3">
          {pendientes.map(t => {
            const vencida = t.fecha_limite && new Date(t.fecha_limite) < new Date()
            return (
              <div key={t.id} className="rounded-xl bg-[#0F1419] border border-white/5 p-4">
                <p className="text-xs text-[#8B96A5]">{TIPO_TAREA_LABEL[t.tipo]} · de {t.creado_por || 'GROUP 360'}</p>
                <p className="text-white font-medium mt-0.5">{t.titulo}</p>
                {t.detalle && <p className="text-sm text-[#8B96A5] mt-1 whitespace-pre-line">{t.detalle}</p>}
                {(t.cliente_nombre || t.cliente_telefono) && (
                  <p className="text-sm text-white/80 mt-1">
                    👤 {t.cliente_nombre}{' '}
                    {t.cliente_telefono && <a className="text-[#1FA67A] underline" href={`tel:${t.cliente_telefono}`}>{t.cliente_telefono}</a>}
                  </p>
                )}
                {t.fecha_limite && <p className={`text-xs mt-1 capitalize ${vencida ? 'text-red-400' : 'text-[#C9A84C]'}`}>📅 {fecha(t.fecha_limite)}{vencida ? ' · vencida' : ''}</p>}
                <div className="flex flex-col sm:flex-row gap-2 mt-3">
                  <input className={input} placeholder="Resultado (¿cómo fue?)" value={resultado[t.id] || ''}
                    onChange={e => setResultado(r => ({ ...r, [t.id]: e.target.value }))} />
                  <button onClick={() => marcarTarea(t, true)} disabled={guardando === t.id}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-[#C9A84C] text-[#0F1419] font-semibold px-4 py-2.5 whitespace-nowrap disabled:opacity-60">
                    {guardando === t.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Hecha
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        {hechas.length > 0 && (
          <div className="mt-4">
            <p className="text-xs uppercase tracking-wider text-white/30 mb-2">Últimas completadas</p>
            {hechas.map(t => (
              <button key={t.id} onClick={() => marcarTarea(t, false)} className="flex items-center gap-2 text-sm text-[#8B96A5] py-1 text-left">
                <CheckCircle2 size={15} className="text-[#1FA67A] shrink-0" /> <span className="line-through">{t.titulo}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Objetivos */}
      <section className={card}>
        <Titulo icono={Target}>Mis objetivos del mes</Titulo>
        <div className="grid sm:grid-cols-2 gap-4">
          {d.objetivos.map(o => {
            const pct = o.meta ? Math.min(100, Math.round((o.hecho / o.meta) * 100)) : 0
            return (
              <div key={o.id}>
                <div className="flex justify-between text-sm"><span className="text-white">{o.label}</span><span className="text-[#8B96A5]">{o.hecho} / {o.meta}</span></div>
                <div className="h-2 rounded-full bg-white/5 mt-1.5 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#1FA67A] to-[#C9A84C] transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Clientes */}
      <section className={card}>
        <Titulo icono={UserPlus}>Mis clientes</Titulo>
        <form onSubmit={subirCliente} className="grid sm:grid-cols-2 gap-3">
          <input className={input} placeholder="Nombre del cliente *" value={cliente.nombre} onChange={e => setCliente(c => ({ ...c, nombre: e.target.value }))} required />
          <input className={input} placeholder="Teléfono" inputMode="tel" value={cliente.telefono} onChange={e => setCliente(c => ({ ...c, telefono: e.target.value }))} />
          <select className={input} value={cliente.tipo} onChange={e => setCliente(c => ({ ...c, tipo: e.target.value }))}>
            <option value="comprador">Comprador</option><option value="vendedor">Vendedor (captación)</option>
            <option value="inversor">Inversor</option><option value="alquiler">Alquiler</option>
          </select>
          <input className={input} placeholder="Zona" value={cliente.zona} onChange={e => setCliente(c => ({ ...c, zona: e.target.value }))} />
          <textarea className={`${input} sm:col-span-2`} rows={2} placeholder="Qué busca o qué vende, presupuesto, urgencia…" value={cliente.notas} onChange={e => setCliente(c => ({ ...c, notas: e.target.value }))} />
          <button disabled={guardando === 'cliente'} className="sm:col-span-2 flex items-center justify-center gap-2 rounded-lg bg-[#1FA67A] text-white font-semibold py-2.5 disabled:opacity-60">
            {guardando === 'cliente' && <Loader2 size={15} className="animate-spin" />} Añadir cliente
          </button>
          {msgCliente && <p className="sm:col-span-2 text-sm text-[#8B96A5]">{msgCliente}</p>}
        </form>
        {d.clientes.length > 0 && (
          <div className="mt-4 divide-y divide-white/5">
            {d.clientes.map(c => (
              <div key={c.id} className="py-2 text-sm flex justify-between gap-3">
                <span className="text-white">{c.nombre} <span className="text-[#8B96A5]">· {c.tipo}{c.zona ? ` · ${c.zona}` : ''}</span></span>
                <span className="text-white/30 whitespace-nowrap">{fecha(c.created_at, false)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Formación */}
      <section className={card}>
        <Titulo icono={GraduationCap}>Mi formación <span className="text-sm text-[#8B96A5] font-normal">{pasosHechos}/{FORMACION_PASOS.length}</span></Titulo>
        <div className="h-2 rounded-full bg-white/5 mb-4 overflow-hidden">
          <div className="h-full bg-[#1FA67A]" style={{ width: `${(pasosHechos / FORMACION_PASOS.length) * 100}%` }} />
        </div>
        <div className="space-y-1">
          {FORMACION_PASOS.map(p => {
            const hecho = !!a.formacion[p.id]
            return (
              <button key={p.id} onClick={() => marcarPaso(p.id, !hecho)} disabled={guardando === p.id}
                className="w-full flex items-start gap-3 text-left rounded-lg px-2 py-2 hover:bg-white/5">
                {hecho ? <CheckCircle2 size={20} className="text-[#1FA67A] shrink-0 mt-0.5" /> : <Circle size={20} className="text-white/20 shrink-0 mt-0.5" />}
                <span>
                  <span className={`block ${hecho ? 'text-[#8B96A5] line-through' : 'text-white'}`}>{p.titulo}</span>
                  <span className="block text-xs text-[#8B96A5]">{p.detalle}</span>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Mi equipo / referidos */}
      <section className={card}>
        <Titulo icono={Users}>Haz crecer el equipo</Titulo>
        <p className="text-sm text-[#8B96A5]">Comparte tu enlace con quien quieras traer. Quedará registrado que viene de tu parte.</p>
        <div className="flex flex-wrap gap-2 mt-3">
          <code className="flex-1 min-w-[220px] text-xs text-white bg-[#0F1419] border border-white/10 rounded-lg px-3 py-2.5 break-all">{d.enlace_referido}</code>
          <button onClick={async () => { await navigator.clipboard.writeText(d.enlace_referido); setCopiado(true); setTimeout(() => setCopiado(false), 2000) }}
            className="flex items-center gap-1.5 rounded-lg border border-[#C9A84C]/40 text-[#C9A84C] px-4 py-2 text-sm">
            {copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? 'Copiado' : 'Copiar'}
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(`Te invito a unirte al Equipo 360 de GROUP 360: ${d.enlace_referido}`)}`} target="_blank" rel="noopener noreferrer"
            className="rounded-lg bg-[#25D366] text-[#0F1419] px-4 py-2 text-sm font-semibold">WhatsApp</a>
        </div>
        {d.referidos.length > 0 && (
          <p className="text-sm text-white mt-4">Has traído a {d.referidos.length}: <span className="text-[#8B96A5]">{d.referidos.map(r => r.nombre.split(' ')[0]).join(', ')}</span></p>
        )}
      </section>

      {/* Quiénes somos */}
      <section className={card}>
        <Titulo icono={Compass}>Quiénes somos</Titulo>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><p className="text-xs uppercase tracking-wider text-[#1FA67A]">Misión</p><p className="text-white/90 mt-1">{NOSOTROS.mision}</p></div>
          <div><p className="text-xs uppercase tracking-wider text-[#C9A84C]">Visión</p><p className="text-white/90 mt-1">{NOSOTROS.vision}</p></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          {NOSOTROS.valores.map(v => (
            <div key={v.titulo} className="rounded-xl bg-[#0F1419] border border-white/5 p-3">
              <p className="text-white text-sm font-medium">{v.titulo}</p><p className="text-xs text-[#8B96A5] mt-1">{v.texto}</p>
            </div>
          ))}
        </div>
        <p className="text-xs uppercase tracking-wider text-white/30 mt-6 mb-3">Dirección del equipo</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {NOSOTROS.direccion.map(p => (
            <div key={p.nombre} className="flex items-center gap-3 rounded-xl bg-[#0F1419] border border-white/5 p-3">
              <div className="h-11 w-11 rounded-full bg-gradient-to-br from-[#1FA67A] to-[#C9A84C] flex items-center justify-center text-[#0F1419] font-bold">{p.iniciales}</div>
              <div><p className="text-white font-medium">{p.nombre}</p><p className="text-xs text-[#C9A84C]">{p.cargo}</p><p className="text-xs text-[#8B96A5]">{p.detalle}</p></div>
            </div>
          ))}
        </div>
        <p className="text-xs uppercase tracking-wider text-white/30 mt-6 mb-2">Nuestra oficina</p>
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(domicilioEmpresa())}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F1419] border border-white/5 px-4 py-3 text-white text-sm hover:border-[#C9A84C]/40">
          <MapPin size={16} className="text-[#C9A84C]" /> {domicilioEmpresa()}
        </a>
        <p className="text-xs text-[#8B96A5] mt-2">{config.contacto.horarioOficina}. Clientes, con cita previa.</p>
      </section>
    </div>
  )
}

export default function PortalAgentePage() {
  return (
    <main className="min-h-screen bg-[#0F1419] px-4 py-8">
      <div className="max-w-3xl mx-auto">
        <p className="text-center text-xl font-bold tracking-wide mb-6">
          <span className="text-[#1FA67A]">GROUP</span> <span className="text-[#C9A84C]">360</span>
          <span className="text-white/40 text-sm font-normal ml-2">Equipo 360</span>
        </p>
        <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="animate-spin text-[#C9A84C]" /></div>}>
          <Portal />
        </Suspense>
      </div>
    </main>
  )
}
