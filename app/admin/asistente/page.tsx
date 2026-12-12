'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Bot, Send, Trash2 } from 'lucide-react'

type Msg = { role: 'user' | 'assistant'; content: string }

const ATAJOS = [
  ['☀️ Parte del día', '¿Qué hay hoy? Dame el parte del día por prioridad.'],
  ['💬 Mensajes', '¿Qué mensajes de WhatsApp están sin contestar? Redáctame la respuesta de los 3 más urgentes.'],
  ['📅 Visitas', '¿Qué visitas y llamadas hay esta semana? ¿Hay huecos libres mañana?'],
  ['📞 Captación', '¿Cómo van las campañas de llamadas y la captación de vendedores? ¿A quién hay que llamar a mano?'],
  ['🎬 Vídeos y marketing', '¿Qué propiedades necesitan vídeo, fotos o descripción? Propón 3 reels para esta semana con guion corto.'],
  ['🔔 Seguimientos', '¿Qué seguimientos del CRM están vencidos y qué le digo a cada uno?'],
]

const CLAVE = 'asistente-g360'

export default function AsistentePage() {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const fin = useRef<HTMLDivElement>(null)

  useEffect(() => { try { setMsgs(JSON.parse(localStorage.getItem(CLAVE) || '[]')) } catch {} }, [])
  useEffect(() => {
    localStorage.setItem(CLAVE, JSON.stringify(msgs.slice(-40)))
    fin.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, pensando])

  const enviar = async (pregunta: string) => {
    if (!pregunta.trim() || pensando) return
    const nuevos: Msg[] = [...msgs, { role: 'user', content: pregunta.trim() }]
    setMsgs(nuevos); setTexto(''); setPensando(true)
    try {
      const r = await fetch('/api/admin/asistente', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mensajes: nuevos }),
      })
      const d = await r.json().catch(() => ({}))
      setMsgs([...nuevos, { role: 'assistant', content: r.ok ? d.respuesta : `⚠️ ${d.error || 'Error'}` }])
    } catch {
      setMsgs([...nuevos, { role: 'assistant', content: '⚠️ Sin conexión. Prueba otra vez.' }])
    } finally { setPensando(false) }
  }

  return (
    <main className="min-h-screen bg-[#0F1419] p-4 md:p-6 flex flex-col">
      <div className="max-w-4xl w-full mx-auto flex flex-col flex-1">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-2 rounded-lg bg-[#161D26] border border-white/5 text-[#8B96A5] hover:text-white"><ArrowLeft size={16} /></Link>
            <h1 className="font-playfair text-2xl md:text-3xl font-bold"><span className="gold-text">Asistente IA</span> <span className="text-white/40 text-lg">mensajes, visitas, captación y marketing</span></h1>
          </div>
          {msgs.length > 0 && (
            <button onClick={() => setMsgs([])} title="Nueva conversación" className="p-2 rounded-lg bg-[#161D26] border border-white/5 text-[#8B96A5] hover:text-white"><Trash2 size={15} /></button>
          )}
        </div>

        <div className="flex gap-2 flex-wrap mb-4">
          {ATAJOS.map(([l, p]) => (
            <button key={l} onClick={() => enviar(p)} disabled={pensando}
              className="text-xs px-3 py-2 rounded-lg bg-[#161D26] border border-white/5 text-[#8B96A5] hover:text-white hover:border-[#C9A84C]/30 disabled:opacity-50">{l}</button>
          ))}
        </div>

        <div className="card flex-1 p-4 overflow-y-auto min-h-[50vh] space-y-4">
          {msgs.length === 0 && (
            <div className="text-center text-[#8B96A5] text-sm py-16">
              <Bot size={32} className="mx-auto mb-3 text-[#C9A84C]" />
              Pregúntame qué hay pendiente, pídeme que redacte una respuesta, que agende una visita<br />o que prepare guiones de vídeo. Uso los datos reales del panel.
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${m.role === 'user' ? 'bg-[#C9A84C]/15 text-white' : 'bg-[#0F1419] text-[#D5DCE4] border border-white/5'}`}>
                {m.content}
              </div>
            </div>
          ))}
          {pensando && <div className="text-[#8B96A5] text-sm animate-pulse">Revisando el panel…</div>}
          <div ref={fin} />
        </div>

        <form onSubmit={e => { e.preventDefault(); enviar(texto) }} className="flex gap-2 mt-3">
          <input className="input flex-1" placeholder="Escribe o dicta (Win+H)…" value={texto} onChange={e => setTexto(e.target.value)} />
          <button disabled={pensando || !texto.trim()} className="btn-primary px-4 disabled:opacity-50"><Send size={16} /></button>
        </form>
      </div>
    </main>
  )
}
