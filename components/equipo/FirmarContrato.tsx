'use client'
import { useState } from 'react'
import { CheckCircle2, Clock, Download, Eye, FileSignature, Loader2 } from 'lucide-react'
import FirmaPad from './FirmaPad'

type Estado = { firmado_agente_at: string | null; firmado_g360_at: string | null; firmante_g360?: string | null } | null
const input = 'w-full rounded-full bg-[var(--soft)] border border-transparent px-3 py-2.5 text-[var(--txt)] placeholder-[var(--sub)] focus:outline-none focus:border-[var(--acento)]'
const fecha = (iso: string) => new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// Lectura y firma del Acuerdo Agente 360 dentro del portal del agente
export default function FirmarContrato({ agente, contrato, onFirmado }: {
  agente: { nombre: string; dni: string; domicilio: string }
  contrato: Estado
  onFirmado: () => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [firma, setFirma] = useState<string | null>(null)
  const [f, setF] = useState({ nombre: agente.nombre, dni: agente.dni, domicilio: agente.domicilio, acepto: false, leido: false })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  if (contrato?.firmado_agente_at) {
    const completo = !!contrato.firmado_g360_at
    return (
      <div>
        <p className="flex items-center gap-2 text-[var(--txt)]">
          {completo ? <CheckCircle2 className="text-[var(--acento)]" size={20} /> : <Clock className="text-[var(--acento)]" size={20} />}
          {completo ? 'Contrato firmado por las dos partes' : 'Has firmado tu contrato'}
        </p>
        <p className="text-sm text-[var(--sub)] mt-1">
          Tu firma: {fecha(contrato.firmado_agente_at)}.{' '}
          {completo ? `GROUP 360 (${contrato.firmante_g360 || 'José Luis Jiménez'}): ${fecha(contrato.firmado_g360_at!)}.` : 'Falta la firma de GROUP 360; te avisaremos por WhatsApp.'}
        </p>
        <a href="/api/equipo/portal/contrato" className="inline-flex items-center gap-2 mt-4 rounded-full bg-[var(--inv)] text-[var(--inv-txt)] font-semibold px-5 py-2.5">
          <Download size={16} /> Descargar contrato firmado
        </a>
      </div>
    )
  }

  const firmar = async () => {
    setError('')
    if (!f.leido || !f.acepto) { setError('Marca las dos casillas para firmar.'); return }
    if (!firma) { setError('Haz tu firma en el recuadro.'); return }
    setEnviando(true)
    const r = await fetch('/api/equipo/portal/firmar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firma, nombre: f.nombre, dni: f.dni, domicilio: f.domicilio, acepto: true }),
    })
    const j = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { setError(j.error || 'No se pudo firmar'); return }
    onFirmado()
  }

  return (
    <div>
      <p className="text-sm text-[var(--sub)]">
        Tu <b className="text-[var(--txt)]">Acuerdo Agente 360</b>: colaboración, formación y reparto de honorarios
        (25 % eXp · 25 % GROUP 360 · <b className="text-[var(--acento)]">50 % para ti</b>). Léelo con calma y fírmalo aquí mismo.
      </p>
      <div className="flex flex-wrap gap-2 mt-4">
        <a href="/api/equipo/portal/contrato?ver=1" target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] text-[var(--txt)] px-4 py-2.5 text-sm">
          <Eye size={16} /> Leer el contrato
        </a>
        {!abierto && (
          <button onClick={() => setAbierto(true)} className="inline-flex items-center gap-2 rounded-full bg-[var(--inv)] text-[var(--inv-txt)] font-semibold px-5 py-2.5">
            <FileSignature size={16} /> Firmar contrato
          </button>
        )}
      </div>

      {abierto && (
        <div className="mt-5 space-y-3">
          <p className="text-xs text-[var(--sub)]">Confirma tus datos tal como deben aparecer en el contrato:</p>
          <input className={input} placeholder="Nombre y apellidos" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <input className={input} placeholder="DNI / NIE" value={f.dni} onChange={e => setF({ ...f, dni: e.target.value })} />
            <input className={input} placeholder="Domicilio completo" value={f.domicilio} onChange={e => setF({ ...f, domicilio: e.target.value })} />
          </div>
          <FirmaPad onChange={setFirma} />
          <label className="flex items-start gap-2 text-sm text-[var(--txt)]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#3C7300]" checked={f.leido} onChange={e => setF({ ...f, leido: e.target.checked })} />
            He leído el Acuerdo Agente 360 completo.
          </label>
          <label className="flex items-start gap-2 text-sm text-[var(--txt)]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#3C7300]" checked={f.acepto} onChange={e => setF({ ...f, acepto: e.target.checked })} />
            Acepto el contrato y que mi firma electrónica tenga la misma validez que mi firma manuscrita.
          </label>
          {error && <p className="text-sm text-[var(--mal)]">{error}</p>}
          <button onClick={firmar} disabled={enviando}
            className="w-full flex items-center justify-center gap-2 rounded-full bg-[var(--lima)] text-[#101213] font-semibold py-3 disabled:opacity-60">
            {enviando ? <Loader2 size={16} className="animate-spin" /> : <FileSignature size={16} />} Firmar ahora
          </button>
          <p className="text-[11px] text-[var(--sub)]">Se guardan la fecha y hora, tu IP, tu dispositivo y una huella del documento como prueba de la firma.</p>
        </div>
      )}
    </div>
  )
}
