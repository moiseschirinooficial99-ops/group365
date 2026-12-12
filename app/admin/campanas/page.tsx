'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, PhoneCall, Play, Pause, Upload, RefreshCw, Zap } from 'lucide-react'

const GOALS: Record<string, string> = {
  publicidad: 'Leads de publicidad',
  captacion: 'Captación de vendedores', comprador: 'Compradores', reactivacion: 'Reactivar antiguos contactos', inversor: 'Inversores',
}
const ESTADOS: Array<[string, string, string]> = [
  ['pendiente', 'Pendiente', 'text-[#8B96A5]'], ['whatsapp_enviado', 'WhatsApp enviado', 'text-[#1FA67A]'],
  ['en_conversacion', 'Hablando por WhatsApp', 'text-emerald-300'], ['llamando', 'Llamando…', 'text-blue-300'],
  ['no_contesta', 'No contesta', 'text-[#8B96A5]'], ['volver_a_llamar', 'Volver a llamar', 'text-yellow-300'],
  ['interesado', 'Interesado', 'text-orange-300'], ['cita', 'Cita', 'text-purple-300'], ['cerrado', 'Cerrado', 'text-green-400'],
  ['no_interesa', 'No le interesa', 'text-red-300'], ['no_llamar', 'No llamar', 'text-red-400'], ['error', 'Error', 'text-red-400'],
]
const ESTADO_LABEL = Object.fromEntries(ESTADOS.map(([k, l]) => [k, l]))
const ESTADO_COLOR = Object.fromEntries(ESTADOS.map(([k, , c]) => [k, c]))

// CSV de Excel (separado por ; , o tabulador). Columnas reconocidas por nombre.
function leerCsv(texto: string) {
  const lineas = texto.replace(/\r/g, '').split('\n').filter(l => l.trim())
  if (lineas.length === 0) return []
  const sep = [';', '\t', ','].sort((a, b) => lineas[0].split(b).length - lineas[0].split(a).length)[0]
  const partir = (l: string) => {
    const out: string[] = []; let cur = ''; let q = false
    for (const ch of l) {
      if (ch === '"') q = !q
      else if (ch === sep && !q) { out.push(cur); cur = '' }
      else cur += ch
    }
    out.push(cur)
    return out.map(s => s.trim())
  }
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const cab = partir(lineas[0]).map(norm)
  const idx = (...claves: string[]) => cab.findIndex(c => claves.some(k => c.includes(k)))
  let iTel = idx('telefono', 'movil', 'phone', 'tlf', 'celular')
  const iNom = idx('nombre', 'name', 'cliente', 'contacto')
  const iZona = idx('zona', 'poblacion', 'ciudad', 'municipio', 'zone', 'localidad')
  const iNotas = idx('nota', 'observ', 'comentario', 'notes', 'direccion', 'interes', 'anuncio', 'mensaje', 'formulario')
  let filas = lineas.slice(1)
  if (iTel < 0) { iTel = 0; filas = lineas } // sin cabecera: primera columna = teléfono
  return filas.map(l => {
    const c = partir(l)
    return { phone: c[iTel] || '', name: iNom >= 0 ? c[iNom] : '', zone: iZona >= 0 ? c[iZona] : '', notes: iNotas >= 0 ? c[iNotas] : '' }
  }).filter(f => f.phone)
}

export default function CampanasPage() {
  const [info, setInfo] = useState<any>(null)
  const [sel, setSel] = useState<any>(null)
  const [contactos, setContactos] = useState<any[]>([])
  const [filtro, setFiltro] = useState('todos')
  const [nueva, setNueva] = useState<any>(null)
  const [msg, setMsg] = useState('')
  const [auto, setAuto] = useState(false)
  const autoRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const aviso = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 6000) }

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/campanas')
    if (r.ok) {
      const d = await r.json()
      setInfo(d)
      setSel((s: any) => s ? d.campanas.find((c: any) => c.id === s.id) || null : d.campanas[0] || null)
    }
  }, [])
  const cargarContactos = useCallback(async () => {
    if (!sel) return setContactos([])
    const r = await fetch(`/api/admin/campanas/${sel.id}?estado=${filtro}`)
    if (r.ok) setContactos(await r.json())
  }, [sel, filtro])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { cargarContactos() }, [cargarContactos])

  const accion = async (accion: string, extra: Record<string, any> = {}) => {
    if (!sel) return
    const r = await fetch(`/api/admin/campanas/${sel.id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...extra }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) aviso(d.error || 'Error')
    else if (accion === 'tanda') aviso([d.lanzadas ? `📞 ${d.lanzadas} llamada(s) en marcha` : null, d.motivo].filter(Boolean).join(' · ') || 'Nada que hacer ahora')
    await cargar(); await cargarContactos()
    return d
  }

  // Modo automático: mientras esta pantalla esté abierta, lanza una tanda cada 3 minutos.
  useEffect(() => {
    if (autoRef.current) clearInterval(autoRef.current)
    if (auto && sel?.status === 'activa') {
      accion('tanda')
      autoRef.current = setInterval(() => accion('tanda'), 3 * 60_000)
    }
    return () => { if (autoRef.current) clearInterval(autoRef.current) }
  }, [auto, sel?.id, sel?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async () => {
    const contactos = leerCsv(nueva.csv || '')
    if (!contactos.length) return aviso('No encuentro teléfonos en la lista')
    const r = await fetch('/api/admin/campanas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...nueva, csv: undefined, contactos }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) return aviso(d.error || 'Error')
    aviso(`✅ ${d.importados} contactos importados${d.invalidos ? ` · ${d.invalidos} teléfonos no válidos o repetidos` : ''}${d.bloqueados ? ` · ${d.bloqueados} en lista de no llamar` : ''}`)
    setNueva(null); setSel(d.campana); cargar()
  }

  const st = sel?.stats || {}
  const total = Object.values(st).reduce((a: number, b: any) => a + b, 0) as number
  const contactadas = total - (st.pendiente || 0) - (st.llamando || 0)

  return (
    <main className="min-h-screen bg-[#0F1419] p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-2 rounded-lg bg-[#161D26] border border-white/5 text-[#8B96A5] hover:text-white"><ArrowLeft size={16} /></Link>
            <h1 className="font-playfair text-2xl md:text-3xl font-bold"><span className="gold-text">Campañas</span> <span className="text-white/40 text-lg">Alejandra llama, capta y agenda</span></h1>
          </div>
          <button onClick={() => setNueva({ name: '', goal: 'publicidad', first_channel: 'whatsapp', motive: '', consent_origin: '', consent_ok: false, csv: '' })}
            className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"><Upload size={15} /> Nueva campaña</button>
        </div>

        {info && (
          <div className="flex gap-2 flex-wrap mb-4 text-xs">
            <span className={`px-3 py-1.5 rounded-lg border ${info.enHorario ? 'border-green-500/30 text-green-300' : 'border-white/10 text-[#8B96A5]'}`}>
              {info.enHorario ? '🟢 En horario de llamadas' : `⏸ Fuera de horario · ${info.horario}`}
            </span>
            {!info.configurada && <span className="px-3 py-1.5 rounded-lg border border-red-500/30 text-red-300">Faltan las claves de ElevenLabs en Vercel</span>}
            {info.configurada && !info.numeroPropio && <span className="px-3 py-1.5 rounded-lg border border-yellow-500/30 text-yellow-300">Llamando con el número de Alejandra: falta conectar el 611 251 818</span>}
            {msg && <span className="px-3 py-1.5 rounded-lg bg-[#1B7F6F]/15 text-[#1FA67A]">{msg}</span>}
          </div>
        )}

        <div className="grid md:grid-cols-[260px_1fr] gap-4">
          <div className="space-y-2">
            {(info?.campanas || []).map((c: any) => (
              <button key={c.id} onClick={() => { setSel(c); setAuto(false) }}
                className={`card p-3 w-full text-left ${sel?.id === c.id ? 'ring-1 ring-[#C9A84C]/50' : ''}`}>
                <div className="text-white text-sm font-medium truncate">{c.name}</div>
                <div className="text-[11px] text-[#8B96A5]">{GOALS[c.goal]} · {c.status}</div>
                <div className="text-[11px] text-[#C9A84C] mt-1">{(c.stats.cita || 0) + (c.stats.cerrado || 0)} citas/cierres · {c.stats.interesado || 0} interesados</div>
              </button>
            ))}
            {info && info.campanas.length === 0 && <div className="text-[#8B96A5] text-sm">Aún no hay campañas. Crea una e importa tu base de datos.</div>}
          </div>

          {sel && (
            <div>
              <div className="card p-4 mb-4">
                <div className="flex justify-between items-start gap-3 flex-wrap">
                  <div>
                    <div className="text-white font-semibold">{sel.name}</div>
                    <div className="text-xs text-[#8B96A5]">{GOALS[sel.goal]} · origen: {sel.consent_origin}</div>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {sel.status !== 'activa'
                      ? <button onClick={() => accion('activar')} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-green-500/15 border border-green-500/30 text-green-300"><Play size={14} /> Activar</button>
                      : <button onClick={() => { setAuto(false); accion('pausar') }} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-[#8B96A5]"><Pause size={14} /> Pausar</button>}
                    <button disabled={sel.status !== 'activa'} onClick={() => accion('tanda')}
                      className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-[#C9A84C]/15 border border-[#C9A84C]/30 text-[#C9A84C] disabled:opacity-40"><PhoneCall size={14} /> {sel.first_channel === 'whatsapp' ? 'Siguiente tanda' : 'Llamar a los siguientes'}</button>
                    <button disabled={sel.status !== 'activa'} onClick={() => setAuto(a => !a)}
                      className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border disabled:opacity-40 ${auto ? 'bg-purple-500/20 border-purple-500/40 text-purple-200' : 'bg-white/5 border-white/10 text-[#8B96A5]'}`}>
                      <Zap size={14} /> {auto ? 'Automático ON' : 'Automático'}</button>
                    <button onClick={() => { cargar(); cargarContactos() }} className="p-2 rounded-lg bg-white/5 border border-white/10 text-[#8B96A5]"><RefreshCw size={14} /></button>
                  </div>
                </div>
                {auto && <p className="text-[11px] text-purple-300 mt-2">Modo automático: mientras esta pantalla esté abierta, cada 3 minutos {sel.first_channel === 'whatsapp' ? 'se escribe a los siguientes por WhatsApp y Alejandra llama a quien toca' : 'Alejandra llama a una tanda'}, siempre dentro del horario.</p>}
                {sel.first_channel === 'whatsapp' && <p className="text-[11px] text-[#8B96A5] mt-2">💬 Primero WhatsApp: quien pulsa «Sí, llámame» recibe la llamada al momento; quien responde sigue con el bot; a quien no responde en 48 h, Alejandra le llama.</p>}
                <div className="grid grid-cols-3 md:grid-cols-7 gap-2 mt-4">
                  {[['Total', total], ['Respondieron WA', st.en_conversacion || 0], ['Contactadas', contactadas], ['Interesados', st.interesado || 0], ['Citas', st.cita || 0], ['Cierres', st.cerrado || 0], ['Pendientes', st.pendiente || 0]].map(([l, v]) => (
                    <div key={l as string} className="bg-[#0F1419] rounded-lg p-2.5 text-center">
                      <div className="text-white text-lg font-semibold">{v as number}</div>
                      <div className="text-[10px] text-[#8B96A5]">{l}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-1.5 flex-wrap mb-3">
                {[['todos', 'Todos'], ...ESTADOS.map(([k, l]) => [k, l])].map(([k, l]) => (
                  <button key={k} onClick={() => setFiltro(k)}
                    className={`text-[11px] px-2.5 py-1 rounded-full border ${filtro === k ? 'border-[#C9A84C]/50 text-[#C9A84C]' : 'border-white/10 text-[#8B96A5]'}`}>
                    {l}{k !== 'todos' && st[k] ? ` ${st[k]}` : ''}</button>
                ))}
              </div>

              <div className="card divide-y divide-white/5">
                {contactos.map(c => (
                  <div key={c.id} className="p-3 text-sm flex gap-3 items-start">
                    <div className="w-40 shrink-0">
                      <div className="text-white truncate">{c.name || 'Sin nombre'}</div>
                      <div className="text-[11px] text-[#8B96A5]">{c.phone}{c.zone ? ` · ${c.zone}` : ''}</div>
                    </div>
                    <div className={`w-28 shrink-0 text-xs ${ESTADO_COLOR[c.status]}`}>
                      {ESTADO_LABEL[c.status]}
                      <div className="text-[10px] text-[#8B96A5]">{c.attempts} intento(s){c.temperature ? ` · ${c.temperature}` : ''}</div>
                      {(c.wa_followup_sent_at || c.wa_missed_sent_at) && <div className="text-[10px] text-[#1FA67A]">💬 WhatsApp enviado</div>}
                    </div>
                    <div className="text-xs text-[#8B96A5] flex-1 line-clamp-3">{c.result_summary || c.notes || '—'}</div>
                    {c.lead_id && <Link href="/admin/crm" className="text-[11px] text-purple-300 shrink-0">CRM →</Link>}
                  </div>
                ))}
                {contactos.length === 0 && <div className="p-4 text-[#8B96A5] text-sm">Sin contactos en este filtro.</div>}
              </div>
            </div>
          )}
        </div>
      </div>

      {nueva && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setNueva(null)}>
          <div className="card p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold mb-4">Nueva campaña de llamadas</h3>
            <div className="space-y-3">
              <input className="input w-full" placeholder="Nombre (ej. Propietarios Cambrils dic.)" value={nueva.name} onChange={e => setNueva({ ...nueva, name: e.target.value })} />
              <select className="input w-full" value={nueva.goal} onChange={e => setNueva({ ...nueva, goal: e.target.value })}>
                {Object.entries(GOALS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <select className="input w-full" value={nueva.first_channel} onChange={e => setNueva({ ...nueva, first_channel: e.target.value })}>
                <option value="whatsapp">💬 Primero WhatsApp, y se llama a quien responde o a las 48 h (base antigua)</option>
                <option value="llamada">📞 Llamar directamente (leads recientes)</option>
              </select>
              <input className="input w-full" placeholder="Motivo de la llamada (opcional): «te llamo porque…»" value={nueva.motive} onChange={e => setNueva({ ...nueva, motive: e.target.value })} />
              <input className="input w-full" placeholder="¿De dónde salen? (ej. CRM de los anuncios de Meta, nov–dic)" value={nueva.consent_origin} onChange={e => setNueva({ ...nueva, consent_origin: e.target.value })} />
              <div>
                <label className="text-xs text-[#8B96A5] flex items-center gap-2 mb-1.5">
                  <Upload size={12} /> Base de datos: CSV de Excel (columnas nombre, teléfono, zona, notas) o pégala abajo
                </label>
                <input type="file" accept=".csv,.txt" className="text-xs text-[#8B96A5] mb-2"
                  onChange={async e => { const f = e.target.files?.[0]; if (f) setNueva({ ...nueva, csv: await f.text() }) }} />
                <textarea className="input w-full font-mono text-xs" rows={6} placeholder={'nombre;telefono;zona;notas\nMaría López;612345678;Cambrils;piso 3 hab'}
                  value={nueva.csv} onChange={e => setNueva({ ...nueva, csv: e.target.value })} />
                <div className="text-[11px] text-[#8B96A5] mt-1">{leerCsv(nueva.csv || '').length} contactos detectados</div>
              </div>
              <label className="flex gap-2 items-start text-xs text-[#8B96A5]">
                <input type="checkbox" className="mt-0.5" checked={nueva.consent_ok} onChange={e => setNueva({ ...nueva, consent_ok: e.target.checked })} />
                Confirmo que estos contactos han dado su consentimiento para ser llamados o son clientes con relación previa con GROUP 360.
              </label>
              <button onClick={crear} className="btn-primary w-full py-3 text-sm">Crear e importar (queda en pausa)</button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
