'use client'
import { useRef, useState } from 'react'
import { Camera, Loader2 } from 'lucide-react'

export const iniciales = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('')

export function Avatar({ nombre, foto, size = 44, className = '' }: { nombre: string; foto?: string | null; size?: number; className?: string }) {
  const [rota, setRota] = useState<string | null>(null)
  const base = `shrink-0 rounded-full ${className}`
  if (foto && rota !== foto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={foto} alt={nombre} width={size} height={size} onError={() => setRota(foto)} className={`${base} object-cover`} style={{ width: size, height: size }} />
  }
  return (
    <span aria-hidden="true" className={`${base} bg-[var(--soft)] text-[var(--txt)] font-semibold flex items-center justify-center`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {iniciales(nombre)}
    </span>
  )
}

// Recorta al centro y reduce a 512 px antes de subir: pesa poco y se pierde la ubicación que guarda el móvil.
async function preparar(f: File): Promise<Blob> {
  const url = URL.createObjectURL(f)
  try {
    const img = new Image()
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url })
    const lado = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 512, 512)
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 512, 512)
    return await new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('vacía'))), 'image/jpeg', 0.86))
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function FotoPerfil({ nombre, foto, size = 72, onSubida }: { nombre: string; foto: string | null; size?: number; onSubida: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState('')

  const elegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError(''); setSubiendo(true)
    try {
      const blob = await preparar(f).catch(() => null)
      if (!blob) { setError('No se puede leer esa imagen. Prueba con una foto JPG o PNG.'); return }
      const r = await fetch('/api/equipo/foto', { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
      if (!r.ok) { setError((await r.json().catch(() => ({}))).error || 'No se pudo guardar la foto.'); return }
      onSubida()
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <div className="shrink-0">
      <button type="button" onClick={() => ref.current?.click()} disabled={subiendo} aria-label={foto ? 'Cambiar mi foto' : 'Subir mi foto'}
        className="relative block rounded-full" style={{ width: size, height: size }}>
        <Avatar nombre={nombre} foto={foto} size={size} className="!bg-[var(--card)]" />
        <span className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-[var(--lima)] text-[#101213] border-4 border-[var(--bg)] flex items-center justify-center">
          {subiendo ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
        </span>
      </button>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={elegir} />
      {error && <p role="alert" className="text-sm text-[var(--mal)] mt-2 max-w-[220px]">{error}</p>}
    </div>
  )
}
