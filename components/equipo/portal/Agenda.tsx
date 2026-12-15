'use client'
import { useEffect, useState } from 'react'
import { CalendarDays, Video } from 'lucide-react'
import type { Reunion, Tarea } from '@/lib/equipo'
import { IconoTarea } from './piezas'

const TZ = 'Europe/Madrid'
const INICIO = 8, FIN = 21
const dia = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ })
const hm = (d: Date) => d.toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const pos = (d: Date) => {
  const [h, m] = hm(d).split(':').map(Number)
  return Math.max(0, Math.min(100, ((h + m / 60 - INICIO) / (FIN - INICIO)) * 100))
}

// Barra del día de 8 a 21 h: reuniones y tareas en su hora, y dónde estamos ahora.
export default function Agenda({ reuniones, tareas, onAbrir }: { reuniones: Reunion[]; tareas: Tarea[]; onAbrir: (id: string) => void }) {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 60000); return () => clearInterval(t) }, [])

  const todos = [
    ...reuniones.map(r => ({ id: `reunion-${r.id}`, titulo: r.titulo, f: new Date(r.fecha), tarea: null as Tarea | null })),
    ...tareas.filter(t => t.fecha_limite).map(t => ({ id: `tarea-${t.id}`, titulo: t.titulo, f: new Date(t.fecha_limite!), tarea: t as Tarea | null })),
  ].sort((a, b) => +a.f - +b.f)
  const hoy = todos.filter(x => dia(x.f) === dia(ahora))
  const siguiente = todos.find(x => +x.f > +ahora)
  const p = pos(ahora)

  return (
    <section aria-label="Agenda de hoy" className="rounded-[30px] lg:rounded-full bg-[var(--inv)] text-[var(--inv-txt)] p-2 flex flex-col lg:flex-row lg:items-center gap-2 min-w-0 flex-1">
      <div className="flex items-center justify-between gap-3 pl-4 pr-1 pt-1 lg:pt-0">
        <span className="font-semibold whitespace-nowrap">Tu agenda</span>
        <span className="flex items-center gap-2 rounded-full border border-[var(--inv-sub)]/40 px-3.5 py-2 text-sm whitespace-nowrap">
          <CalendarDays size={15} /> {ahora.toLocaleDateString('es-ES', { timeZone: TZ, day: 'numeric', month: 'long' })}
        </span>
      </div>
      <div className="relative h-[62px] shrink-0 lg:shrink lg:flex-1 rounded-full bg-[var(--lima)] text-[#101213] overflow-hidden min-w-0">
        <div className="absolute inset-y-0 left-0 bg-black/10" style={{ width: `${p}%` }} />
        {hoy.length === 0 ? (
          <p className="absolute inset-0 flex items-center px-5 text-sm font-medium"><span className="truncate">
            {siguiente ? `Hoy libre. Lo próximo: ${siguiente.titulo}, ${siguiente.f.toLocaleDateString('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric' })} a las ${hm(siguiente.f)}` : 'Hoy no tienes nada con hora.'}
          </span></p>
        ) : (
          <>
            {[10, 12, 14, 16, 18, 20].map(h => (
              <span key={h} aria-hidden="true" className="absolute bottom-1 text-[10px] font-medium opacity-60 -translate-x-1/2" style={{ left: `${((h - INICIO) / (FIN - INICIO)) * 100}%` }}>{h}</span>
            ))}
            <div className="absolute inset-y-0 left-5 right-5">
              {hoy.map(x => (
                <button key={x.id} type="button" onClick={() => onAbrir(x.id)} title={`${hm(x.f)} · ${x.titulo}`} aria-label={`${hm(x.f)}, ${x.titulo}`}
                  className="absolute top-1 -translate-x-1/2 h-9 pl-1 pr-1 sm:pr-3 rounded-full bg-white text-xs font-semibold flex items-center gap-1.5 hover:z-10 focus-visible:z-10 shadow-sm" style={{ left: `${pos(x.f)}%` }}>
                  <span className="h-7 w-7 rounded-full bg-[#101213] text-white flex items-center justify-center">{x.tarea ? <IconoTarea tipo={x.tarea.tipo} size={13} /> : <Video size={13} />}</span>
                  <span className="hidden sm:inline">{hm(x.f)}</span>
                </button>
              ))}
            </div>
            {p > 0 && p < 100 && <div aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-[#101213]" style={{ left: `${p}%` }} />}
          </>
        )}
      </div>
    </section>
  )
}
