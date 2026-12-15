'use client'
import { GraduationCap, KeyRound, Home, Phone, Pin, Repeat } from 'lucide-react'
import type { TipoTarea } from '@/lib/equipo'

const ICONOS: Record<TipoTarea, typeof Phone> = { llamada: Phone, visita: Home, seguimiento: Repeat, captacion: KeyRound, formacion: GraduationCap, otra: Pin }
export function IconoTarea({ tipo, size = 18 }: { tipo: TipoTarea; size?: number }) {
  const I = ICONOS[tipo] || Pin
  return <I size={size} />
}

export const fecha = (iso: string, conHora = true) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short', ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}) })

export function Filtros<T extends string>({ opciones, valor, onChange, etiqueta }: { opciones: { id: T; label: string; n?: number }[]; valor: T; onChange: (v: T) => void; etiqueta: string }) {
  return (
    <div role="group" aria-label={etiqueta} className="flex gap-2 overflow-x-auto eq-sin-barra p-0.5 max-w-full">
      {opciones.map(o => (
        <button key={o.id} type="button" aria-pressed={valor === o.id} onClick={() => onChange(o.id)}
          className={`h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${valor === o.id ? 'bg-[var(--inv)] text-[var(--inv-txt)] border-transparent' : 'border-[var(--line)] text-[var(--txt)] hover:bg-[var(--card)]'}`}>
          {o.label}{o.n ? <span className="ml-1.5 opacity-60">{o.n}</span> : null}
        </button>
      ))}
    </div>
  )
}

// Cinco puntos, de rojo a verde, según lo que llevas del objetivo
const PUNTOS = ['#F2777A', '#F59B5C', '#F5CF5B', '#A9DB57', '#5FCB62']
export function Puntos({ hecho, meta }: { hecho: number; meta: number }) {
  const n = meta > 0 ? (hecho > 0 ? Math.max(1, Math.min(5, Math.floor((hecho / meta) * 5))) : 0) : 0
  return (
    <span aria-hidden="true" className="flex gap-1">
      {PUNTOS.map((c, i) => <span key={c} className="h-3 w-3 rounded-full" style={{ background: i < n ? c : 'color-mix(in srgb, currentColor 20%, transparent)' }} />)}
    </span>
  )
}

export function Cifra({ n, label, extra, mal }: { n: number; label: string; extra?: string; mal?: boolean }) {
  return (
    <div className="relative flex items-end gap-2">
      <span className="text-4xl sm:text-5xl font-medium tracking-tight leading-none tabular-nums">{n}</span>
      <span className="text-sm text-[var(--sub)] leading-tight pb-0.5 max-w-[72px]">
        {extra && <span className={`block w-fit whitespace-nowrap rounded-full px-2 py-0.5 mb-1 text-[11px] font-semibold ${mal ? 'bg-[var(--mal-bg)] text-[var(--mal)]' : 'bg-[var(--lima)] text-[#101213]'}`}>{extra}</span>}
        {label}
      </span>
    </div>
  )
}
