'use client'
import { useCallback, useEffect, useState } from 'react'
import { Bell, ListChecks, Loader2, Send, Trash2, Video, X } from 'lucide-react'
import {
  REMITENTES, TIPOS_TAREA, TIPO_TAREA_LABEL,
  type Agente, type Aviso, type Reunion, type Tarea, type TipoTarea,
} from '@/lib/equipo'

const card = 'rounded-xl bg-[#161D26] border border-white/5'
const input = 'w-full bg-[#0F1419] border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-white/30'
const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

type Clase = 'tarea' | 'aviso' | 'reunion'

// Envío de tareas, avisos y reuniones desde el panel de José Luis y Moisés
export default function Comunicar({ agentes }: { agentes: Agente[] }) {
  const [clase, setClase] = useState<Clase>('tarea')
  const [remitente, setRemitente] = useState<string>(REMITENTES[0])
  const [para, setPara] = useState<string[]>([]) // vacío = todo el equipo
  const [whatsapp, setWhatsapp] = useState(true)
  const [f, setF] = useState({
    tipo: 'llamada' as TipoTarea, titulo: '', detalle: '', cliente_nombre: '', cliente_telefono: '', fecha: '',
    audio_nicol: false, duracion_min: 60, meet_url: '',
  })
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState('')
  const [hist, setHist] = useState<{ tareas: Tarea[]; avisos: Aviso[]; reuniones: Reunion[] }>({ tareas: [], avisos: [], reuniones: [] })

  useEffect(() => {
    const r = localStorage.getItem('g360_remitente')
    if (r) setRemitente(r)
  }, [])
  const cambiarRemitente = (r: string) => { setRemitente(r); localStorage.setItem('g360_remitente', r) }

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/equipo/comunicar')
    if (r.ok) setHist(await r.json())
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const equipo = agentes.filter(a => a.estado === 'formacion' || a.estado === 'activo')
  const conPendientes = agentes.filter(a => a.estado === 'pendiente')
  const nombre = (id: string) => agentes.find(a => a.id === id)?.nombre || '—'
  const set = (k: string, v: any) => setF(p => ({ ...p, [k]: v }))
  const toggle = (id: string) => setPara(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    if (clase === 'reunion' && !f.fecha) { setMsg('Pon la fecha y hora de la reunión.'); return }
    setEnviando(true)
    const comun = { clase, agente_ids: para.length ? para : null, creado_por: remitente, whatsapp, titulo: f.titulo }
    const extra =
      clase === 'tarea'
        ? { tipo: f.tipo, detalle: f.detalle, cliente_nombre: f.cliente_nombre, cliente_telefono: f.cliente_telefono, fecha_limite: f.fecha ? new Date(f.fecha).toISOString() : null }
        : clase === 'aviso'
          ? { mensaje: f.detalle, audio_nicol: f.audio_nicol }
          : { descripcion: f.detalle, fecha: new Date(f.fecha).toISOString(), duracion_min: Number(f.duracion_min) || 60, meet_url: f.meet_url }
    const r = await fetch('/api/admin/equipo/comunicar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...comun, ...extra }),
    })
    const j = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setMsg(`⚠️ ${j.error || 'No se pudo enviar'}${j.detalle ? ` (${j.detalle})` : ''}`); return }
    setMsg(`✅ Enviado a ${j.destinatarios} agente(s).${whatsapp ? ` WhatsApp con plantilla: ${j.whatsapp_plantilla}/${j.destinatarios}.` : ''}${j.audios ? ` Audios de Nicol: ${j.audios}.` : ''}`)
    setF(p => ({ ...p, titulo: '', detalle: '', cliente_nombre: '', cliente_telefono: '', fecha: '', meet_url: '', audio_nicol: false }))
    cargar()
  }

  const cambiarTarea = async (t: Tarea, estado: string) => {
    await fetch('/api/admin/equipo/comunicar', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tarea_id: t.id, estado }) })
    cargar()
  }
  const borrarReunion = async (id: string) => {
    await fetch(`/api/admin/equipo/comunicar?reunion=${id}`, { method: 'DELETE' })
    cargar()
  }

  const pendientes = hist.tareas.filter(t => t.estado === 'pendiente')
  const hechas = hist.tareas.filter(t => t.estado === 'hecha').slice(0, 15)

  return (
    <div className="grid lg:grid-cols-[1.1fr_1fr] gap-5">
      {/* Formulario */}
      <form onSubmit={enviar} className={`${card} p-5 space-y-3 h-fit`}>
        <div className="flex rounded-lg overflow-hidden border border-white/10 text-sm">
          {([['tarea', ListChecks, 'Tarea'], ['aviso', Bell, 'Aviso'], ['reunion', Video, 'Reunión']] as const).map(([k, I, l]) => (
            <button type="button" key={k} onClick={() => setClase(k)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 ${clase === k ? 'bg-[#C9A84C] text-[#0F1419] font-semibold' : 'text-[#8B96A5]'}`}>
              <I size={14} /> {l}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-sm text-[#8B96A5]">
          Envía:
          {REMITENTES.map(r => (
            <button type="button" key={r} onClick={() => cambiarRemitente(r)}
              className={`px-3 py-1 rounded-full border ${remitente === r ? 'border-[#C9A84C] text-[#C9A84C]' : 'border-white/10'}`}>{r}</button>
          ))}
        </div>

        <div>
          <p className="text-sm text-[#8B96A5] mb-1.5">Para: <span className="text-white">{para.length ? `${para.length} agente(s)` : 'todo el equipo (en formación y activos)'}</span></p>
          <div className="flex flex-wrap gap-1.5">
            {[...equipo, ...conPendientes].map(a => (
              <button type="button" key={a.id} onClick={() => toggle(a.id)}
                className={`text-xs px-2.5 py-1 rounded-full border ${para.includes(a.id) ? 'bg-[#1FA67A]/20 border-[#1FA67A] text-white' : 'border-white/10 text-[#8B96A5]'}`}>
                {a.nombre.split(' ').slice(0, 2).join(' ')}{a.estado === 'pendiente' ? ' ·pend.' : ''}
              </button>
            ))}
            {para.length > 0 && <button type="button" onClick={() => setPara([])} className="text-xs text-[#8B96A5] underline">todo el equipo</button>}
          </div>
        </div>

        {clase === 'tarea' && (
          <select className={input} value={f.tipo} onChange={e => set('tipo', e.target.value)}>
            {TIPOS_TAREA.map(t => <option key={t} value={t}>{TIPO_TAREA_LABEL[t]}</option>)}
          </select>
        )}
        <input className={input} required minLength={3} placeholder={clase === 'tarea' ? 'Qué tiene que hacer (p. ej. Llamar a Marta, compradora en Salou)' : clase === 'aviso' ? 'Título del aviso' : 'Título de la reunión'}
          value={f.titulo} onChange={e => set('titulo', e.target.value)} />
        <textarea className={input} rows={3} placeholder={clase === 'reunion' ? 'Orden del día (opcional)' : 'Detalles (opcional)'} value={f.detalle} onChange={e => set('detalle', e.target.value)} />

        {clase === 'tarea' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <input className={input} placeholder="Cliente (opcional)" value={f.cliente_nombre} onChange={e => set('cliente_nombre', e.target.value)} />
            <input className={input} placeholder="Teléfono del cliente" value={f.cliente_telefono} onChange={e => set('cliente_telefono', e.target.value)} />
          </div>
        )}
        {(clase === 'tarea' || clase === 'reunion') && (
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs text-[#8B96A5]">{clase === 'tarea' ? 'Para cuándo (opcional)' : 'Fecha y hora'}
              <input type="datetime-local" className={`${input} mt-1`} value={f.fecha} onChange={e => set('fecha', e.target.value)} />
            </label>
            {clase === 'reunion' && (
              <label className="text-xs text-[#8B96A5]">Duración (min)
                <input type="number" min={10} max={480} className={`${input} mt-1`} value={f.duracion_min} onChange={e => set('duracion_min', e.target.value)} />
              </label>
            )}
          </div>
        )}
        {clase === 'reunion' && (
          <div className="flex gap-2">
            <input className={input} placeholder="Enlace de Google Meet (https://meet.google.com/…)" value={f.meet_url} onChange={e => set('meet_url', e.target.value)} />
            <a href="https://meet.new" target="_blank" rel="noopener noreferrer" className="shrink-0 text-sm px-3 py-2 rounded-lg border border-[#1FA67A]/40 text-[#1FA67A]">Crear Meet</a>
          </div>
        )}

        <label className="flex items-center gap-2 text-sm text-white">
          <input type="checkbox" className="accent-[#C9A84C] h-4 w-4" checked={whatsapp} onChange={e => setWhatsapp(e.target.checked)} />
          Avisar por WhatsApp
        </label>
        {clase === 'aviso' && whatsapp && (
          <label className="flex items-center gap-2 text-sm text-white">
            <input type="checkbox" className="accent-[#C9A84C] h-4 w-4" checked={f.audio_nicol} onChange={e => set('audio_nicol', e.target.checked)} />
            Además, nota de voz de Nicol <span className="text-xs text-[#8B96A5]">(llega a quien haya escrito en las últimas 24 h)</span>
          </label>
        )}

        <button disabled={enviando} className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#C9A84C] text-[#0F1419] font-semibold py-2.5 disabled:opacity-60">
          {enviando ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Enviar
        </button>
        {msg && <p className="text-sm text-[#8B96A5]">{msg}</p>}
      </form>

      {/* Seguimiento */}
      <div className="space-y-5">
        <section className={`${card} p-5`}>
          <p className="text-white font-medium mb-3">Tareas pendientes ({pendientes.length})</p>
          {pendientes.length === 0 && <p className="text-sm text-[#8B96A5]">Nada pendiente.</p>}
          <div className="space-y-2 max-h-[340px] overflow-auto pr-1">
            {pendientes.map(t => {
              const vencida = t.fecha_limite && new Date(t.fecha_limite) < new Date()
              return (
                <div key={t.id} className="flex items-start gap-2 text-sm border-b border-white/5 pb-2">
                  <div className="flex-1">
                    <p className="text-white">{TIPO_TAREA_LABEL[t.tipo].split(' ')[0]} {t.titulo}</p>
                    <p className="text-xs text-[#8B96A5]">{nombre(t.agente_id)} · de {t.creado_por}{t.fecha_limite ? ` · ` : ''}
                      {t.fecha_limite && <span className={vencida ? 'text-red-400' : ''}>{fecha(t.fecha_limite)}</span>}</p>
                  </div>
                  <button title="Cancelar" onClick={() => cambiarTarea(t, 'cancelada')} className="text-white/30 hover:text-red-400"><X size={15} /></button>
                </div>
              )
            })}
          </div>
        </section>

        <section className={`${card} p-5`}>
          <p className="text-white font-medium mb-3">Completadas recientemente</p>
          {hechas.length === 0 && <p className="text-sm text-[#8B96A5]">Aún ninguna.</p>}
          {hechas.map(t => (
            <div key={t.id} className="text-sm border-b border-white/5 py-2">
              <p className="text-white">✅ {t.titulo} <span className="text-[#8B96A5]">· {nombre(t.agente_id)}</span></p>
              {t.resultado && <p className="text-xs text-[#C9A84C] mt-0.5">{t.resultado}</p>}
            </div>
          ))}
        </section>

        <section className={`${card} p-5`}>
          <p className="text-white font-medium mb-3">Reuniones</p>
          {hist.reuniones.length === 0 && <p className="text-sm text-[#8B96A5]">Sin reuniones programadas.</p>}
          {hist.reuniones.map(r => (
            <div key={r.id} className="flex items-start gap-2 text-sm border-b border-white/5 py-2">
              <div className="flex-1">
                <p className="text-white">{r.titulo}</p>
                <p className="text-xs text-[#8B96A5] capitalize">{fecha(r.fecha)} · {r.agente_ids?.length ? `${r.agente_ids.length} agente(s)` : 'todo el equipo'}
                  {r.meet_url && <> · <a className="text-[#1FA67A] underline normal-case" href={r.meet_url} target="_blank" rel="noopener noreferrer">Meet</a></>}</p>
              </div>
              <button title="Anular" onClick={() => borrarReunion(r.id)} className="text-white/30 hover:text-red-400"><Trash2 size={15} /></button>
            </div>
          ))}
        </section>

        <section className={`${card} p-5`}>
          <p className="text-white font-medium mb-3">Últimos avisos</p>
          {hist.avisos.length === 0 && <p className="text-sm text-[#8B96A5]">Sin avisos.</p>}
          {hist.avisos.slice(0, 8).map(v => (
            <p key={v.id} className="text-sm border-b border-white/5 py-2 text-white">{v.titulo}
              <span className="text-xs text-[#8B96A5]"> · {v.agente_id ? nombre(v.agente_id) : 'todos'} · {v.creado_por}</span></p>
          ))}
        </section>
      </div>
    </div>
  )
}
