'use client'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { CampoClave } from '@/components/equipo/AccesoPortal'
import { CheckCircle2, Loader2, Users } from 'lucide-react'

type Referente = { id: string; nombre: string }

const input =
  'w-full rounded-lg bg-[#0F1419] border border-white/10 px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-[#C9A84C]/60'
const label = 'block text-sm text-[#8B96A5] mb-1.5'

function Formulario() {
  const sp = useSearchParams()
  const c = sp.get('c') || ''
  const r = sp.get('r') || ''
  const [referentes, setReferentes] = useState<Referente[]>([])
  const [valido, setValido] = useState<boolean | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [hecho, setHecho] = useState(false)
  const [error, setError] = useState('')
  const [f, setF] = useState({
    nombre: '', dni: '', telefono: '', email: '', clave: '', domicilio: '', zona: '',
    autonomo: false, experiencia: '', referido_por: '', web: '',
  })
  const set = (k: string, v: any) => setF(p => ({ ...p, [k]: v }))

  useEffect(() => {
    if (!c) { setValido(false); return }
    fetch(`/api/equipo?c=${encodeURIComponent(c)}${r ? `&r=${encodeURIComponent(r)}` : ''}`)
      .then(async res => {
        if (res.status === 403) { setValido(false); return }
        const d = res.ok ? await res.json().catch(() => []) : []
        const lista = Array.isArray(d) ? d : []
        setReferentes(lista)
        if (r && lista.some((x: Referente) => x.id === r)) set('referido_por', r)
        setValido(true)
      })
      .catch(() => setValido(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, r])

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!f.nombre || !f.telefono || !f.email) { setError('Nombre, teléfono y email son obligatorios.'); return }
    if (f.clave.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return }
    setEnviando(true)
    try {
      const r = await fetch('/api/equipo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, c, referido_por: f.referido_por || null }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'No se pudo enviar.')
      setHecho(true)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  if (valido === null) {
    return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-[#C9A84C]" /></div>
  }

  if (!valido) {
    return (
      <div className="text-center py-20">
        <p className="text-white text-lg">Este enlace no es válido o ha caducado.</p>
        <p className="text-[#8B96A5] mt-2">Pide el enlace actualizado a tu responsable en GROUP 360.</p>
      </div>
    )
  }

  if (hecho) {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center py-16">
        <CheckCircle2 className="mx-auto text-[#1FA67A]" size={56} />
        <h2 className="text-2xl text-white mt-5 font-semibold">¡Bienvenido/a al equipo!</h2>
        <p className="text-[#8B96A5] mt-3 max-w-sm mx-auto">
          Ya tienes tu portal del agente: tu contrato, tu plan de formación y tus tareas. Entra cuando quieras en <b className="text-white">group360iniciativas.com/equipo</b> con tu email y tu contraseña.
        </p>
        <a href="/equipo/portal" className="inline-block mt-7 rounded-lg bg-[#C9A84C] text-[#0F1419] font-semibold px-6 py-3 hover:brightness-110">
          Entrar en mi portal
        </a>
      </motion.div>
    )
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div>
        <label className={label}>Nombre y apellidos *</label>
        <input className={input} value={f.nombre} onChange={e => set('nombre', e.target.value)} autoComplete="name" required />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={label}>Teléfono (WhatsApp) *</label>
          <input className={input} value={f.telefono} onChange={e => set('telefono', e.target.value)} inputMode="tel" autoComplete="tel" required />
        </div>
        <div>
          <label className={label}>Email *</label>
          <input className={input} type="email" value={f.email} onChange={e => set('email', e.target.value)} autoComplete="email" required />
        </div>
      </div>
      <div>
        <label htmlFor="alta-clave" className={label}>Crea tu contraseña * (mínimo 8 caracteres)</label>
        <CampoClave id="alta-clave" value={f.clave} onChange={v => set('clave', v)} nueva />
        <p className="text-xs text-[#8B96A5] mt-1.5">Con tu email y esta contraseña entrarás siempre en tu portal.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={label}>DNI / NIE</label>
          <input className={input} value={f.dni} onChange={e => set('dni', e.target.value)} />
        </div>
        <div>
          <label className={label}>Zona donde trabajas</label>
          <input className={input} value={f.zona} onChange={e => set('zona', e.target.value)} placeholder="Ej. Reus, Salou, Tarragona" />
        </div>
      </div>
      <div>
        <label className={label}>Domicilio</label>
        <input className={input} value={f.domicilio} onChange={e => set('domicilio', e.target.value)} autoComplete="street-address" />
      </div>
      <div>
        <label className={label}>¿Quién te ha traído al equipo?</label>
        <select className={input} value={f.referido_por} onChange={e => set('referido_por', e.target.value)}>
          <option value="">Directamente GROUP 360</option>
          {referentes.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Experiencia en el sector (opcional)</label>
        <textarea className={input} rows={3} value={f.experiencia} onChange={e => set('experiencia', e.target.value)} placeholder="Años, agencias anteriores, especialidad…" />
      </div>
      <label className="flex items-center gap-3 text-white cursor-pointer select-none">
        <input type="checkbox" className="h-5 w-5 accent-[#C9A84C]" checked={f.autonomo} onChange={e => set('autonomo', e.target.checked)} />
        Ya estoy dado/a de alta como autónomo/a
      </label>
      {/* Trampa anti-bots: oculta para las personas */}
      <input type="text" tabIndex={-1} autoComplete="off" className="hidden" value={f.web} onChange={e => set('web', e.target.value)} aria-hidden="true" />

      {error && <p className="text-red-400 text-sm">{error}</p>}

      <button type="submit" disabled={enviando} className="w-full rounded-lg bg-[#C9A84C] text-[#0F1419] font-semibold py-3.5 hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2">
        {enviando && <Loader2 size={18} className="animate-spin" />} Unirme al equipo
      </button>
      <p className="text-xs text-[#8B96A5] text-center">
        Tus datos los trata GRUPO 360 INICIATIVAS S.L. para gestionar tu incorporación al equipo. Más información en nuestra{' '}
        <a href="/privacidad" className="underline">política de privacidad</a>.
      </p>
    </form>
  )
}

export default function UneteEquipoPage() {
  return (
    <main className="min-h-screen bg-[#0F1419] px-4 py-10">
      <div className="max-w-xl mx-auto">
        <div className="text-center mb-8">
          <p className="text-2xl font-bold tracking-wide">
            <span className="text-[#1FA67A]">GROUP</span> <span className="text-[#C9A84C]">360</span>
          </p>
          <div className="inline-flex items-center gap-2 mt-6 text-[#C9A84C] text-sm uppercase tracking-widest">
            <Users size={16} /> Equipo 360
          </div>
          <h1 className="text-3xl text-white font-semibold mt-2">Únete al equipo</h1>
          <p className="text-[#8B96A5] mt-3">
            Formación, acompañamiento y una plataforma propia para que hagas crecer tu negocio inmobiliario.
          </p>
        </div>
        <div className="rounded-2xl bg-[#161D26] border border-white/5 p-6 sm:p-8">
          <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="animate-spin text-[#C9A84C]" /></div>}>
            <Formulario />
          </Suspense>
        </div>
      </div>
    </main>
  )
}
