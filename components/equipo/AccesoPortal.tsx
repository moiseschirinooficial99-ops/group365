'use client'
import { useState } from 'react'
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'

const input = 'w-full rounded-2xl bg-[var(--soft)] border border-transparent px-4 py-3 text-[var(--txt)] placeholder-[var(--sub)] focus:outline-none focus:border-[var(--acento)]'
const etiqueta = 'block text-sm text-[var(--sub)] mb-1.5'
const boton = 'w-full rounded-full bg-[var(--inv)] text-[var(--inv-txt)] font-semibold py-3 hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2'

export function CampoClave({ id, value, onChange, nueva = false }: { id: string; value: string; onChange: (v: string) => void; nueva?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <div className="relative">
      <input id={id} className={`${input} pr-12`} type={ver ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
        autoComplete={nueva ? 'new-password' : 'current-password'} minLength={nueva ? 8 : undefined} maxLength={100} required />
      <button type="button" onClick={() => setVer(v => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        className="absolute inset-y-0 right-0 px-4 text-[var(--sub)] hover:text-[var(--txt)]">
        {ver ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}

// Pantalla de entrada al portal: correo + contraseña, y recuperación por WhatsApp.
export function EntrarPortal({ aviso, onDentro }: { aviso?: string; onDentro: () => void }) {
  const [modo, setModo] = useState<'entrar' | 'recuperar'>('entrar')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState(false)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(''); setCargando(true)
    try {
      const r = await fetch(modo === 'entrar' ? '/api/equipo/acceso' : '/api/equipo/acceso/recuperar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modo === 'entrar' ? { email, clave } : { email }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setError(j.error || 'No se pudo completar. Inténtalo de nuevo.'); return }
      if (modo === 'entrar') onDentro()
      else setEnviado(true)
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally {
      setCargando(false)
    }
  }
  const cambiar = (m: 'entrar' | 'recuperar') => { setModo(m); setError(''); setEnviado(false) }

  return (
    <div className="max-w-md mx-auto rounded-[28px] bg-[var(--card)] p-6 sm:p-8">
      <h1 className="text-2xl text-[var(--txt)] font-semibold">{modo === 'entrar' ? 'Entra en tu portal' : 'Recupera tu acceso'}</h1>
      <p className="text-sm text-[var(--sub)] mt-2 mb-6">
        {modo === 'entrar' ? 'Con el correo y la contraseña de tu alta en el Equipo 360.' : 'Te mandamos un WhatsApp con un botón para entrar y crear otra contraseña.'}
      </p>
      {aviso && modo === 'entrar' && <p className="text-sm text-[var(--acento)] mb-4">{aviso}</p>}
      {enviado ? (
        <p className="text-[var(--txt)] text-sm" role="status">Si ese correo está en el equipo, te llegará un WhatsApp en un momento. Abre el botón y crea tu contraseña.</p>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label htmlFor="acceso-email" className={etiqueta}>Correo</label>
            <input id="acceso-email" className={input} type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required />
          </div>
          {modo === 'entrar' && (
            <div>
              <label htmlFor="acceso-clave" className={etiqueta}>Contraseña</label>
              <CampoClave id="acceso-clave" value={clave} onChange={setClave} />
            </div>
          )}
          {error && <p className="text-[var(--mal)] text-sm" role="alert">{error}</p>}
          <button type="submit" disabled={cargando} className={boton}>
            {cargando && <Loader2 size={18} className="animate-spin" />} {modo === 'entrar' ? 'Entrar' : 'Enviarme el WhatsApp'}
          </button>
        </form>
      )}
      <button type="button" onClick={() => cambiar(modo === 'entrar' ? 'recuperar' : 'entrar')} className="mt-5 text-sm text-[var(--acento)] hover:underline">
        {modo === 'entrar' ? '¿No tienes contraseña o la has olvidado?' : 'Volver a entrar'}
      </button>
    </div>
  )
}

// Dentro del portal: crear la contraseña (la primera vez) o cambiarla.
export function MiClave({ email, tieneClave, onGuardada }: { email: string; tieneClave: boolean; onGuardada: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [clave, setClave] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(false)

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(''); setCargando(true)
    try {
      const r = await fetch('/api/equipo/acceso', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setError(j.error || 'No se pudo guardar.'); return }
      setClave(''); setAbierto(false); setHecho(true); onGuardada()
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  if (tieneClave && !abierto) {
    return (
      <p className="text-sm text-[var(--sub)]">
        {hecho && <span className="text-[var(--acento)]">Contraseña guardada. </span>}
        Entras con {email} en group360iniciativas.com/equipo ·{' '}
        <button type="button" onClick={() => { setAbierto(true); setHecho(false) }} className="text-[var(--acento)] hover:underline">Cambiar contraseña</button>
      </p>
    )
  }
  return (
    <section className={`rounded-[28px] bg-[var(--card)] p-5 sm:p-6 ${tieneClave ? '' : 'ring-2 ring-[var(--lima)]'}`}>
      <h2 className="flex items-center gap-2 text-lg text-[var(--txt)] font-semibold"><KeyRound size={18} className="text-[var(--acento)]" />{tieneClave ? 'Cambia tu contraseña' : 'Crea tu contraseña'}</h2>
      <p className="text-sm text-[var(--sub)] mt-1 mb-4">Entrarás siempre con <b className="text-[var(--txt)]">{email}</b> y esta contraseña, desde cualquier móvil u ordenador.</p>
      <form onSubmit={guardar} className="space-y-3 max-w-md">
        {/* Para que el navegador guarde el correo junto a la contraseña */}
        <input type="email" value={email} autoComplete="username" readOnly hidden />
        <label htmlFor="mi-clave" className={etiqueta}>Contraseña nueva (mínimo 8 caracteres)</label>
        <CampoClave id="mi-clave" value={clave} onChange={setClave} nueva />
        {error && <p className="text-[var(--mal)] text-sm" role="alert">{error}</p>}
        <button type="submit" disabled={cargando} className={boton}>{cargando && <Loader2 size={18} className="animate-spin" />} Guardar contraseña</button>
        {tieneClave && <button type="button" onClick={() => setAbierto(false)} className="text-sm text-[var(--sub)] hover:text-[var(--txt)]">Cancelar</button>}
      </form>
    </section>
  )
}
