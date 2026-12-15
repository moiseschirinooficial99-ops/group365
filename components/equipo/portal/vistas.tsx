'use client'
import { useState } from 'react'
import { ArrowUpRight, Bell, CalendarPlus, Check, CheckCircle2, Circle, Copy, Loader2, MapPin, Video } from 'lucide-react'
import { config, domicilioEmpresa } from '@/lib/config'
import { ESTADO_AGENTE_LABEL, FORMACION_PASOS, NOSOTROS, type Aviso, type EstadoAgente, type Reunion } from '@/lib/equipo'
import { Avatar } from './Avatar'
import { Cifra, fecha, Puntos } from './piezas'

export const h1 = 'text-4xl font-medium tracking-tight'
export const h2 = 'text-xl sm:text-2xl font-medium tracking-tight'
const bloque = 'rounded-[22px] bg-[var(--inv-2)] p-5'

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

// Columna derecha: próxima reunión, objetivos y avisos
export function Resumen({ reuniones, objetivos, avisos }: {
  reuniones: Reunion[]; objetivos: { id: string; label: string; meta: number; hecho: number }[]; avisos: Aviso[]
}) {
  const [r, ...resto] = reuniones
  return (
    <aside className="rounded-[30px] bg-[var(--inv)] text-[var(--inv-txt)] p-3 self-start space-y-3">
      <section id={r ? `reunion-${r.id}` : undefined} className={bloque}>
        <h2 className="text-sm text-[var(--inv-sub)]">Próxima reunión</h2>
        {!r && <p className="mt-1">No hay ninguna programada.</p>}
        {r && (
          <>
            <p className="text-2xl font-medium leading-tight mt-1 break-words">{r.titulo}</p>
            <p className="mt-1">{fecha(r.fecha)} · {r.duracion_min} min</p>
            {r.descripcion && <p className="text-sm text-[var(--inv-sub)] mt-2 whitespace-pre-line break-words">{r.descripcion}</p>}
            <div className="flex gap-2 mt-4">
              {r.meet_url && <a className="eq-btn-lima flex-1" href={r.meet_url} target="_blank" rel="noopener noreferrer"><Video size={17} /> Entrar en Meet</a>}
              <a className="h-11 w-11 shrink-0 rounded-full bg-[var(--inv)] flex items-center justify-center" href={calendarioGoogle(r)}
                target="_blank" rel="noopener noreferrer" aria-label="Añadir a Google Calendar"><CalendarPlus size={18} /></a>
            </div>
            {resto.slice(0, 3).map(x => (
              <a key={x.id} id={`reunion-${x.id}`} href={x.meet_url || calendarioGoogle(x)} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 mt-3 rounded-2xl bg-[var(--inv)] px-4 py-3 text-sm">
                <span className="min-w-0"><b className="block font-semibold truncate">{x.titulo}</b><span className="text-[var(--inv-sub)]">{fecha(x.fecha)}</span></span>
                <ArrowUpRight size={17} className="shrink-0" />
              </a>
            ))}
          </>
        )}
      </section>

      <section className={bloque}>
        <h2 className="text-lg font-medium mb-4">Objetivos del mes</h2>
        <ul className="space-y-3.5">
          {objetivos.map(o => (
            <li key={o.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{o.label}<span className="block text-[var(--inv-sub)] tabular-nums">{o.hecho} de {o.meta}</span></span>
              <Puntos hecho={o.hecho} meta={o.meta} />
            </li>
          ))}
        </ul>
      </section>

      <section className={bloque}>
        <h2 className="text-lg font-medium mb-4 flex items-center gap-2"><Bell size={17} /> Avisos</h2>
        {avisos.length === 0 && <p className="text-sm text-[var(--inv-sub)]">Sin avisos por ahora.</p>}
        <ul className="space-y-4">
          {avisos.slice(0, 5).map(v => (
            <li key={v.id} className="relative pl-5 text-sm">
              <span className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--lima)]" />
              <b className="font-semibold break-words">{v.titulo}</b>
              {v.mensaje && <p className="text-[var(--inv-sub)] whitespace-pre-line break-words">{v.mensaje}</p>}
              <p className="text-xs text-[var(--inv-sub)] mt-0.5">{v.creado_por ? `${v.creado_por} · ` : ''}{fecha(v.created_at)}</p>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}

export function Formacion({ hechos, guardando, onMarcar }: { hechos: Record<string, string>; guardando: string | null; onMarcar: (paso: string, hecho: boolean) => void }) {
  const siguiente = FORMACION_PASOS.find(p => !hechos[p.id])?.id
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4 mb-6">
        <h1 className={h1}>Formación</h1>
        <Cifra n={FORMACION_PASOS.filter(p => hechos[p.id]).length} label={`de ${FORMACION_PASOS.length} pasos`} />
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {FORMACION_PASOS.map((p, i) => {
          const hecho = !!hechos[p.id]
          return (
            <button key={p.id} type="button" aria-pressed={hecho} disabled={guardando === p.id} onClick={() => onMarcar(p.id, !hecho)}
              className={`eq-tarjeta text-left min-h-[170px] flex flex-col disabled:opacity-60 ${p.id === siguiente ? 'eq-lima' : ''}`}>
              <span className="flex items-center justify-between w-full text-sm text-[var(--sub)]">
                Paso {i + 1}
                {guardando === p.id ? <Loader2 size={24} className="animate-spin" /> : hecho ? <CheckCircle2 size={24} className="text-[var(--acento)]" /> : <Circle size={24} />}
              </span>
              <b className="text-xl font-medium mt-4">{p.titulo}</b>
              <span className="text-sm text-[var(--sub)] mt-1">{p.detalle}</span>
              <span className="mt-auto pt-4 text-sm font-semibold">{hecho ? `Hecho el ${fecha(hechos[p.id], false)}` : 'Marcar como hecho'}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

export function Equipo({ enlace, referidos }: { enlace: string; referidos: { nombre: string; estado: EstadoAgente; foto: string | null }[] }) {
  const [copia, setCopia] = useState<'' | 'ok' | 'mal'>('')
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace)
      setCopia('ok')
      setTimeout(() => setCopia(''), 2000)
    } catch { setCopia('mal') }
  }
  return (
    <>
      <h1 className={`${h1} mb-6`}>Equipo</h1>
      <section className="eq-tarjeta eq-lima">
        <h2 className={h2}>Trae a alguien al equipo</h2>
        <p className="text-[var(--sub)] mt-1">Quien se apunte con tu enlace queda registrado de tu parte.</p>
        <div className="flex flex-wrap gap-2 mt-4">
          <button type="button" className="eq-btn !bg-[#101213] !text-white" onClick={copiar}>
            {copia === 'ok' ? <Check size={17} /> : <Copy size={17} />} {copia === 'ok' ? 'Enlace copiado' : 'Copiar mi enlace'}
          </button>
          <a className="eq-btn-linea !border-[#101213]/40" target="_blank" rel="noopener noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(`Te invito a unirte al Equipo 360 de GROUP 360: ${enlace}`)}`}>Enviar por WhatsApp</a>
        </div>
        {copia === 'mal' && <p className="text-sm mt-3 break-all">Cópialo a mano: {enlace}</p>}
      </section>

      {referidos.length > 0 && (
        <section className="mt-8">
          <h2 className={`${h2} mb-4`}>Has traído a {referidos.length}</h2>
          <div className="flex flex-wrap gap-3">
            {referidos.map((r, i) => (
              <div key={i} className="flex items-center gap-3 rounded-full bg-[var(--card)] p-2 pr-6">
                <Avatar nombre={r.nombre} foto={r.foto} />
                <span><b className="block font-semibold">{r.nombre}</b><span className="text-sm text-[var(--sub)]">{ESTADO_AGENTE_LABEL[r.estado]}</span></span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className={`${h2} mb-4`}>Dirección</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {NOSOTROS.direccion.map(p => (
            <div key={p.nombre} className="eq-tarjeta flex items-center gap-4">
              <Avatar nombre={p.nombre} size={56} />
              <div><b className="font-semibold text-lg">{p.nombre}</b><p>{p.cargo}</p><p className="text-sm text-[var(--sub)]">{p.detalle}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-[30px] bg-[var(--inv)] text-[var(--inv-txt)] p-6 sm:p-8">
        <div className="grid sm:grid-cols-2 gap-8">
          <div><h2 className="text-xl font-medium">Misión</h2><p className="text-[var(--inv-sub)] mt-2">{NOSOTROS.mision}</p></div>
          <div><h2 className="text-xl font-medium">Visión</h2><p className="text-[var(--inv-sub)] mt-2">{NOSOTROS.vision}</p></div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 mt-9">
          {NOSOTROS.valores.map(v => <div key={v.titulo}><b className="font-semibold">{v.titulo}</b><p className="text-sm text-[var(--inv-sub)] mt-1">{v.texto}</p></div>)}
        </div>
      </section>

      <a className="eq-tarjeta mt-4 flex items-center gap-4" target="_blank" rel="noopener noreferrer"
        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(domicilioEmpresa())}`}>
        <span className="h-12 w-12 shrink-0 rounded-full bg-[var(--soft)] flex items-center justify-center"><MapPin size={19} /></span>
        <span className="flex-1"><b className="font-semibold block">{domicilioEmpresa()}</b><span className="text-sm text-[var(--sub)]">{config.contacto.horarioOficina}. Clientes, con cita previa.</span></span>
        <ArrowUpRight size={20} className="shrink-0" />
      </a>
    </>
  )
}
