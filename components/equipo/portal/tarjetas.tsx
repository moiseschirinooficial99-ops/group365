'use client'
import { useState } from 'react'
import { Check, Loader2, Phone, RotateCcw, X } from 'lucide-react'
import { TIPO_TAREA_LABEL, type ClienteAgente, type Tarea } from '@/lib/equipo'
import { Avatar } from './Avatar'
import { fecha, IconoTarea } from './piezas'

export const TIPO_CLIENTE = { comprador: 'Comprador', vendedor: 'Vendedor', inversor: 'Inversor', alquiler: 'Alquiler' } as const
export type TipoCliente = keyof typeof TIPO_CLIENTE

const tipoTarea = (t: Tarea) => (TIPO_TAREA_LABEL[t.tipo] || 'Tarea').replace(/^\S+\s/, '')
export const vencida = (t: Tarea) => !!t.fecha_limite && new Date(t.fecha_limite) < new Date()

export function TarjetaTarea({ t, destacada, guardando, onMarcar }: {
  t: Tarea; destacada: boolean; guardando: boolean; onMarcar: (hecha: boolean, resultado: string) => void
}) {
  const [cerrando, setCerrando] = useState(false)
  const [resultado, setResultado] = useState(t.resultado || '')
  const hecha = t.estado === 'hecha'
  const hueco = destacada ? ({ '--eq-hueco': '#101213', '--eq-hueco-txt': '#FFFFFF' } as React.CSSProperties) : undefined

  return (
    <article id={`tarea-${t.id}`} className={`eq-tarjeta flex flex-col min-h-[220px] scroll-mt-6 ${destacada ? 'eq-lima' : ''}`}>
      <div className="flex items-center gap-3 pr-14 min-h-[44px]">
        {t.cliente_nombre
          ? <Avatar nombre={t.cliente_nombre} />
          : <span className="h-11 w-11 shrink-0 rounded-full bg-[var(--soft)] flex items-center justify-center"><IconoTarea tipo={t.tipo} /></span>}
        <div className="min-w-0">
          <p className="font-semibold truncate">{t.cliente_nombre || tipoTarea(t)}</p>
          <p className="text-sm text-[var(--sub)] truncate">{t.cliente_nombre ? tipoTarea(t) : `De ${t.creado_por || 'GROUP 360'}`}</p>
        </div>
      </div>
      {t.cliente_telefono && !hecha && (
        <div className="eq-muesca" style={hueco}>
          <a href={`tel:${t.cliente_telefono}`} aria-label={`Llamar a ${t.cliente_nombre || t.cliente_telefono}`}><Phone size={18} /></a>
        </div>
      )}
      <h3 className={`text-xl font-medium leading-snug mt-5 break-words ${hecha ? 'line-through opacity-60' : ''}`}>{t.titulo}</h3>
      {t.detalle && <p className="text-sm text-[var(--sub)] mt-1 whitespace-pre-line break-words">{t.detalle}</p>}
      {t.fecha_limite && !hecha && (
        <p className={`text-sm font-medium mt-2 ${vencida(t) ? 'text-[var(--mal)]' : ''}`}>{vencida(t) ? 'Venció: ' : ''}{fecha(t.fecha_limite)}</p>
      )}
      {hecha && t.resultado && <p className="text-sm text-[var(--sub)] mt-2">Resultado: {t.resultado}</p>}
      <div className="mt-auto pt-5">
        {hecha ? (
          <button type="button" className="eq-btn-linea w-full" disabled={guardando} onClick={() => onMarcar(false, '')}>
            <RotateCcw size={16} /> Volver a pendiente
          </button>
        ) : cerrando ? (
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); onMarcar(true, resultado) }}>
            <input autoFocus className="eq-campo min-w-0" aria-label="Resultado" placeholder="¿Cómo fue?" maxLength={1000}
              value={resultado} onChange={e => setResultado(e.target.value)} />
            <button className="eq-btn !px-4" disabled={guardando} aria-label="Guardar como hecha">
              {guardando ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            </button>
            <button type="button" className="px-1" aria-label="Cancelar" onClick={() => setCerrando(false)}><X size={18} /></button>
          </form>
        ) : (
          <button type="button" className={destacada ? 'eq-btn w-full !bg-[#101213] !text-white' : 'eq-btn-linea w-full'} onClick={() => setCerrando(true)}>
            <Check size={17} /> Marcar como hecha
          </button>
        )}
      </div>
    </article>
  )
}

export function TarjetaCliente({ c }: { c: ClienteAgente }) {
  return (
    <article className="eq-tarjeta min-h-[190px] flex flex-col">
      <Avatar nombre={c.nombre} size={48} />
      {c.telefono && (
        <div className="eq-muesca"><a href={`tel:${c.telefono}`} aria-label={`Llamar a ${c.nombre}`}><Phone size={18} /></a></div>
      )}
      <h3 className="text-lg font-semibold mt-3 break-words">{c.nombre}</h3>
      {c.notas && <p className="text-sm text-[var(--sub)] line-clamp-2">{c.notas}</p>}
      <div className="mt-auto pt-4 flex flex-wrap items-center gap-1.5 text-xs font-medium">
        <span className="rounded-full bg-[var(--soft)] px-3 py-1.5">{TIPO_CLIENTE[c.tipo]}</span>
        {c.zona && <span className="rounded-full bg-[var(--soft)] px-3 py-1.5">{c.zona}</span>}
        <span className="ml-auto text-[var(--sub)]">{fecha(c.created_at, false)}</span>
      </div>
    </article>
  )
}

export function NuevoCliente({ onGuardado, onCerrar }: { onGuardado: () => void; onCerrar: () => void }) {
  const [c, setC] = useState({ nombre: '', telefono: '', tipo: 'comprador', zona: '', notas: '' })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const set = (k: string, v: string) => setC(p => ({ ...p, [k]: v }))

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(''); setEnviando(true)
    try {
      const r = await fetch('/api/equipo/portal/clientes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setError(j.error || 'No se pudo guardar el cliente.'); return }
      onGuardado()
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="eq-tarjeta grid sm:grid-cols-2 gap-3 mb-5">
      <div className="sm:col-span-2 flex items-center justify-between">
        <h2 className="text-xl font-medium">Cliente nuevo</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="h-11 w-11 rounded-full bg-[var(--soft)] flex items-center justify-center"><X size={18} /></button>
      </div>
      <input autoFocus className="eq-campo" aria-label="Nombre" placeholder="Nombre *" value={c.nombre} onChange={e => set('nombre', e.target.value)} required minLength={2} />
      <input className="eq-campo" aria-label="Teléfono" placeholder="Teléfono" inputMode="tel" value={c.telefono} onChange={e => set('telefono', e.target.value)} />
      <select className="eq-campo" aria-label="Tipo de cliente" value={c.tipo} onChange={e => set('tipo', e.target.value)}>
        {Object.entries(TIPO_CLIENTE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input className="eq-campo" aria-label="Zona" placeholder="Zona" value={c.zona} onChange={e => set('zona', e.target.value)} />
      <textarea className="eq-campo sm:col-span-2" aria-label="Notas" rows={3} placeholder="Qué busca o qué vende, presupuesto, urgencia…" value={c.notas} onChange={e => set('notas', e.target.value)} />
      {error && <p role="alert" className="sm:col-span-2 text-sm text-[var(--mal)]">{error}</p>}
      <button className="eq-btn sm:col-span-2" disabled={enviando}>{enviando && <Loader2 size={16} className="animate-spin" />} Guardar cliente</button>
    </form>
  )
}
