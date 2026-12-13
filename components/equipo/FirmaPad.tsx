'use client'
import { useEffect, useRef, useState } from 'react'
import { Eraser } from 'lucide-react'

// Recuadro para firmar con el dedo (móvil) o el ratón. Devuelve un PNG (data URL) o null si está vacío.
export default function FirmaPad({ onChange, alto = 170 }: { onChange: (png: string | null) => void; alto?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const dibujando = useRef(false)
  const trazos = useRef(0)
  const [vacio, setVacio] = useState(true)

  useEffect(() => {
    const c = ref.current!
    const ratio = window.devicePixelRatio || 1
    c.width = c.offsetWidth * ratio
    c.height = alto * ratio
    const ctx = c.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0A1F44'
  }, [alto])

  const punto = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const inicio = (e: React.PointerEvent) => {
    e.preventDefault()
    ref.current!.setPointerCapture(e.pointerId)
    dibujando.current = true
    const ctx = ref.current!.getContext('2d')!
    const p = punto(e)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
  }
  const mover = (e: React.PointerEvent) => {
    if (!dibujando.current) return
    const ctx = ref.current!.getContext('2d')!
    const p = punto(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    trazos.current++
  }
  const fin = () => {
    if (!dibujando.current) return
    dibujando.current = false
    if (trazos.current > 15) {
      setVacio(false)
      onChange(ref.current!.toDataURL('image/png'))
    }
  }
  const borrar = () => {
    const c = ref.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    trazos.current = 0
    setVacio(true)
    onChange(null)
  }

  return (
    <div>
      <div className="relative rounded-xl bg-white border-2 border-dashed border-[#C9A84C]/60 overflow-hidden" style={{ height: alto }}>
        <canvas
          ref={ref}
          className="w-full h-full touch-none cursor-crosshair"
          onPointerDown={inicio}
          onPointerMove={mover}
          onPointerUp={fin}
          onPointerLeave={fin}
        />
        {vacio && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-gray-400 text-sm">Firma aquí con el dedo</span>}
        <span className="pointer-events-none absolute left-4 right-4 bottom-8 border-b border-gray-300" />
      </div>
      <button type="button" onClick={borrar} className="mt-2 flex items-center gap-1.5 text-xs text-[#8B96A5] hover:text-white">
        <Eraser size={13} /> Borrar y repetir
      </button>
    </div>
  )
}
