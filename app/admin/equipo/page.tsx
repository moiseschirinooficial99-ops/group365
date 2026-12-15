'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Copy, Check, Download, Loader2, Users, GitBranch, Search, Send, Megaphone, Link2 } from 'lucide-react'
import Comunicar from './Comunicar'
import FirmaPad from '@/components/equipo/FirmaPad'
import { ESTADOS_AGENTE, ESTADO_AGENTE_LABEL, FORMACION_PASOS, OBJETIVOS, OBJETIVOS_POR_DEFECTO, type Agente, type EstadoAgente } from '@/lib/equipo'

const ESTADO_STYLE: Record<EstadoAgente, string> = {
  pendiente: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  formacion: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
  activo: 'text-[#1FA67A] bg-[#1FA67A]/10 border-[#1FA67A]/30',
  baja: 'text-gray-400 bg-white/5 border-white/10',
}

const card = 'rounded-xl bg-[#161D26] border border-white/5'

export default function EquipoPage() {
  const [agentes, setAgentes] = useState<Agente[]>([])
  const [codigo, setCodigo] = useState('')
  const [cargando, setCargando] = useState(true)
  const [filtro, setFiltro] = useState<EstadoAgente | 'todos'>('todos')
  const [busca, setBusca] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [pdf, setPdf] = useState<string | null>(null)
  const [contratos, setContratos] = useState<Record<string, { agente: string | null; g360: string | null }>>({})
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [firmando, setFirmando] = useState<Agente | null>(null)
  const [firmaG360, setFirmaG360] = useState<string | null>(null)
  const [firmante, setFirmante] = useState('José Luis Jiménez')
  const [enviandoFirma, setEnviandoFirma] = useState(false)
  const [vista, setVista] = useState<'lista' | 'arbol' | 'comunicar'>('lista')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/equipo')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Error')
      setAgentes(d.agentes || [])
      setContratos(d.contratos || {})
      setFotos(d.fotos || {})
      setCodigo(d.codigo || '')
    } catch (e: any) {
      setAviso(`No se pudo cargar el equipo: ${e.message}. ¿Está creada la tabla agentes (db/sql_equipo.sql)?`)
    } finally {
      setCargando(false)
    }
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const porId = useMemo(() => Object.fromEntries(agentes.map(a => [a.id, a])), [agentes])
  const hijos = useMemo(() => {
    const m: Record<string, Agente[]> = {}
    for (const a of agentes) {
      const k = a.referido_por && porId[a.referido_por] ? a.referido_por : 'raiz'
      ;(m[k] ||= []).push(a)
    }
    return m
  }, [agentes, porId])

  const enlace = typeof window !== 'undefined' && codigo
    ? `${window.location.origin}/equipo/unete?c=${encodeURIComponent(codigo)}`
    : ''

  const copiar = async () => {
    await navigator.clipboard.writeText(enlace)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  const guardar = async (id: string, cambios: Partial<Agente>) => {
    const r = await fetch('/api/admin/equipo', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...cambios }),
    })
    const d = await r.json()
    if (!r.ok) { setAviso(d.error || 'No se pudo guardar'); return }
    setAgentes(prev => prev.map(a => (a.id === id ? d : a)))
  }

  // Enlace personal del portal: copiar, enviar por WhatsApp o renovar
  const portal = async (a: Agente, accion: 'enlace' | 'enviar' | 'renovar') => {
    if (accion === 'renovar' && !window.confirm(`¿Invalidar el enlace actual de ${a.nombre}? Tendrás que enviarle el nuevo.`)) return
    const r = await fetch('/api/admin/equipo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id, accion }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setAviso(d.error || 'No se pudo'); return }
    if (accion === 'enviar') {
      setAviso(d.plantilla ? `✅ WhatsApp de bienvenida enviado a ${a.nombre}.`
        : `⚠️ La plantilla de bienvenida aún no está aprobada en Meta: se intentó texto normal (solo llega si ${a.nombre} os escribió en las últimas 24 h). Enlace copiado para mandarlo a mano.`)
      if (!d.plantilla) await navigator.clipboard.writeText(d.enlace).catch(() => {})
      return
    }
    await navigator.clipboard.writeText(d.enlace).catch(() => {})
    setAviso(`🔗 Enlace del portal de ${a.nombre} copiado${accion === 'renovar' ? ' (el anterior ya no funciona)' : ''}.`)
    if (accion === 'renovar') cargar()
  }

  // Genera el Acuerdo Agente 360 con los datos del agente ya puestos
  // Descarga el contrato firmado (con página de firmas y evidencias)
  const descargarFirmado = async (a: Agente) => {
    setPdf(a.id)
    const r = await fetch(`/api/admin/equipo/contrato?agente=${a.id}`)
    if (r.ok) {
      const url = URL.createObjectURL(await r.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = `acuerdo-agente-360-firmado-${a.nombre.replace(/\s+/g, '-').toLowerCase()}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } else setAviso((await r.json().catch(() => ({}))).error || 'No se pudo descargar')
    setPdf(null)
  }

  const contrafirmar = async () => {
    if (!firmando || !firmaG360) return
    setEnviandoFirma(true)
    const r = await fetch('/api/admin/equipo/contrato', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agente_id: firmando.id, firma: firmaG360, firmante }),
    })
    const d = await r.json().catch(() => ({}))
    setEnviandoFirma(false)
    if (!r.ok) { setAviso(d.error || 'No se pudo firmar'); return }
    setAviso(`✅ Contrato de ${firmando.nombre} firmado por las dos partes. Se le ha avisado por WhatsApp.`)
    setFirmando(null); setFirmaG360(null)
    cargar()
  }

  const anularFirma = async (a: Agente) => {
    if (!window.confirm(`¿Anular la firma del contrato de ${a.nombre}? Tendrá que volver a firmarlo en su portal.`)) return
    await fetch(`/api/admin/equipo/contrato?agente=${a.id}`, { method: 'DELETE' })
    cargar()
  }

  const contrato = async (a: Agente) => {
    setPdf(a.id)
    try {
      const r = await fetch('/api/admin/generate-contract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'acuerdo_agente',
          datos: {
            nombre_destinatario: a.nombre,
            email_destinatario: a.email,
            dni_agente: a.dni || '',
            domicilio_agente: a.domicilio || '',
            telefono_agente: `+${a.telefono}`,
          },
        }),
      })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error generando el PDF')
      const url = URL.createObjectURL(await r.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = `acuerdo-agente-360-${a.nombre.replace(/\s+/g, '-').toLowerCase()}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch (e: any) {
      setAviso(e.message)
    } finally {
      setPdf(null)
    }
  }

  const lista = agentes.filter(a =>
    (filtro === 'todos' || a.estado === filtro) &&
    (!busca || `${a.nombre} ${a.email} ${a.telefono} ${a.zona || ''}`.toLowerCase().includes(busca.toLowerCase())),
  )
  const cuenta = (e: EstadoAgente) => agentes.filter(a => a.estado === e).length

  const Fila = ({ a }: { a: Agente }) => {
    const ref = a.referido_por ? porId[a.referido_por]?.nombre : null
    const nRef = hijos[a.id]?.length || 0
    const open = abierto === a.id
    return (
      <div className={`${card} p-4`}>
        <div className="flex flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {fotos[a.id] && <img src={fotos[a.id]} alt="" className="h-11 w-11 rounded-full object-cover" />}
          <button onClick={() => setAbierto(open ? null : a.id)} className="text-left flex-1 min-w-[200px]">
            <p className="text-white font-medium">{a.nombre}</p>
            <p className="text-xs text-[#8B96A5]">
              +{a.telefono} · {a.email}{a.zona ? ` · ${a.zona}` : ''}
            </p>
            <p className="text-xs text-[#8B96A5] mt-0.5">
              Le trajo: <span className="text-white/80">{ref || 'GROUP 360'}</span>
              {nRef > 0 && <> · Ha traído a <span className="text-[#C9A84C]">{nRef}</span></>}
              {' · '}{a.autonomo ? 'Autónomo' : 'Sin alta de autónomo'}
              {' · '}Formación {FORMACION_PASOS.filter(p => a.formacion?.[p.id]).length}/{FORMACION_PASOS.length}
            </p>
          </button>
          <span className={`text-xs px-2.5 py-1 rounded-full border ${ESTADO_STYLE[a.estado]}`}>{ESTADO_AGENTE_LABEL[a.estado]}</span>
          <select
            value={a.estado}
            onChange={e => guardar(a.id, { estado: e.target.value as EstadoAgente })}
            className="bg-[#0F1419] border border-white/10 rounded-lg px-2 py-1.5 text-sm text-white"
          >
            {ESTADOS_AGENTE.map(e => <option key={e} value={e}>{ESTADO_AGENTE_LABEL[e]}</option>)}
          </select>
          {(() => {
            const c = contratos[a.id]
            if (!c?.agente) return (
              <button onClick={() => contrato(a)} disabled={pdf === a.id} title="Sin firmar: descarga el borrador"
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-white/10 text-[#8B96A5] hover:text-white disabled:opacity-50">
                {pdf === a.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Sin firmar
              </button>
            )
            if (!c.g360) return (
              <button onClick={() => { setFirmando(a); setFirmaG360(null) }}
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-[#C9A84C] text-[#0F1419] font-semibold">
                ✍️ Firmar por GROUP 360
              </button>
            )
            return (
              <button onClick={() => descargarFirmado(a)} disabled={pdf === a.id}
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-[#1FA67A]/40 text-[#1FA67A] hover:bg-[#1FA67A]/10 disabled:opacity-50">
                {pdf === a.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Firmado ✓
              </button>
            )
          })()}
        </div>
        {open && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
            <p className="text-[#8B96A5]">DNI/NIE: <span className="text-white">{a.dni || '—'}</span></p>
            <p className="text-[#8B96A5]">Domicilio: <span className="text-white">{a.domicilio || '—'}</span></p>
            <p className="text-[#8B96A5] sm:col-span-2">Experiencia: <span className="text-white">{a.experiencia || '—'}</span></p>
            <p className="text-[#8B96A5]">Alta: <span className="text-white">{new Date(a.created_at).toLocaleDateString('es-ES')}</span></p>
            <label className="text-[#8B96A5] flex items-center gap-2">
              Le trajo:
              <select
                value={a.referido_por || ''}
                onChange={e => guardar(a.id, { referido_por: e.target.value || null })}
                className="bg-[#0F1419] border border-white/10 rounded-lg px-2 py-1 text-white"
              >
                <option value="">GROUP 360</option>
                {agentes.filter(x => x.id !== a.id).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </label>
            <textarea
              defaultValue={a.notas || ''}
              onBlur={e => e.target.value !== (a.notas || '') && guardar(a.id, { notas: e.target.value })}
              placeholder="Notas internas (se guardan al salir del campo)"
              rows={2}
              className="sm:col-span-2 bg-[#0F1419] border border-white/10 rounded-lg px-3 py-2 text-white"
            />
            <label className="text-[#8B96A5] flex items-center gap-2">
              Mentor:
              <input
                defaultValue={a.mentor || ''}
                onBlur={e => e.target.value !== (a.mentor || '') && guardar(a.id, { mentor: e.target.value })}
                placeholder="Nombre del mentor"
                className="flex-1 bg-[#0F1419] border border-white/10 rounded-lg px-2 py-1 text-white"
              />
            </label>
            <div className="text-[#8B96A5] flex flex-wrap items-center gap-2">
              Objetivos/mes:
              {OBJETIVOS.map(o => (
                <label key={o.id} className="flex items-center gap-1 text-xs">
                  {o.label}
                  <input
                    type="number" min={0} max={999}
                    defaultValue={a.objetivos?.[o.id] ?? OBJETIVOS_POR_DEFECTO[o.id]}
                    onBlur={e => {
                      const objetivos = { ...OBJETIVOS_POR_DEFECTO, ...(a.objetivos || {}), [o.id]: Number(e.target.value) || 0 }
                      if (objetivos[o.id] !== (a.objetivos?.[o.id] ?? OBJETIVOS_POR_DEFECTO[o.id])) guardar(a.id, { objetivos })
                    }}
                    className="w-14 bg-[#0F1419] border border-white/10 rounded px-1.5 py-0.5 text-white"
                  />
                </label>
              ))}
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
              <span className="text-[#8B96A5] flex items-center gap-1"><Link2 size={14} /> Portal del agente:</span>
              <button onClick={() => portal(a, 'enviar')} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366]"><Send size={12} /> Enviar por WhatsApp</button>
              <button onClick={() => portal(a, 'enlace')} className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-white/10 text-white"><Copy size={12} /> Copiar enlace</button>
              <button onClick={() => portal(a, 'renovar')} className="text-xs px-2.5 py-1 rounded-lg border border-white/10 text-[#8B96A5] hover:text-red-300">Renovar enlace</button>
              {contratos[a.id]?.agente && (
                <>
                  <button onClick={() => descargarFirmado(a)} className="text-xs px-2.5 py-1 rounded-lg border border-white/10 text-white">Descargar contrato firmado</button>
                  <button onClick={() => anularFirma(a)} className="text-xs px-2.5 py-1 rounded-lg border border-white/10 text-[#8B96A5] hover:text-red-300">Anular firma</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  const Arbol = ({ padre, nivel }: { padre: string; nivel: number }) => (
    <>
      {(hijos[padre] || []).map(a => (
        <div key={a.id}>
          <div className="flex items-center gap-2 py-1.5" style={{ paddingLeft: nivel * 24 }}>
            <span className="text-white/30">{nivel > 0 ? '└' : '•'}</span>
            <span className="text-white">{a.nombre}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${ESTADO_STYLE[a.estado]}`}>{ESTADO_AGENTE_LABEL[a.estado]}</span>
            {(hijos[a.id]?.length || 0) > 0 && <span className="text-xs text-[#C9A84C]">{hijos[a.id].length} referido(s)</span>}
          </div>
          {nivel < 15 && <Arbol padre={a.id} nivel={nivel + 1} />}
        </div>
      ))}
    </>
  )

  return (
    <main className="min-h-screen bg-[#0F1419] px-4 sm:px-8 py-8">
      <div className="max-w-6xl mx-auto">
        <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-[#8B96A5] hover:text-white">
          <ArrowLeft size={16} /> Panel
        </Link>
        <h1 className="text-3xl text-white font-semibold mt-4 flex items-center gap-3">
          <Users className="text-[#C9A84C]" /> Equipo 360
        </h1>

        {aviso && <p className="mt-4 text-sm text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-2">{aviso}</p>}

        <section className={`${card} p-5 mt-6`}>
          <p className="text-sm text-[#8B96A5]">Enlace de alta para nuevos agentes (envíalo por WhatsApp)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <code className="flex-1 min-w-[260px] text-sm text-white bg-[#0F1419] border border-white/10 rounded-lg px-3 py-2 break-all">
              {enlace || '…'}
            </code>
            <button onClick={copiar} disabled={!enlace} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C9A84C] text-[#0F1419] font-medium">
              {copiado ? <Check size={16} /> : <Copy size={16} />} {copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
          {ESTADOS_AGENTE.map(e => (
            <button key={e} onClick={() => setFiltro(filtro === e ? 'todos' : e)} className={`${card} p-4 text-left ${filtro === e ? 'ring-1 ring-[#C9A84C]/60' : ''}`}>
              <p className="text-2xl text-white font-semibold">{cuenta(e)}</p>
              <p className="text-xs text-[#8B96A5]">{ESTADO_AGENTE_LABEL[e]}</p>
            </button>
          ))}
        </section>

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nombre, email, teléfono o zona"
              className="w-full bg-[#161D26] border border-white/5 rounded-lg pl-9 pr-3 py-2 text-white text-sm" />
          </div>
          <div className="flex rounded-lg overflow-hidden border border-white/10 text-sm">
            <button onClick={() => setVista('lista')} className={`px-3 py-2 ${vista === 'lista' ? 'bg-white/10 text-white' : 'text-[#8B96A5]'}`}>Lista</button>
            <button onClick={() => setVista('arbol')} className={`px-3 py-2 flex items-center gap-1.5 ${vista === 'arbol' ? 'bg-white/10 text-white' : 'text-[#8B96A5]'}`}>
              <GitBranch size={14} /> Quién trajo a quién
            </button>
            <button onClick={() => setVista('comunicar')} className={`px-3 py-2 flex items-center gap-1.5 ${vista === 'comunicar' ? 'bg-[#C9A84C] text-[#0F1419] font-semibold' : 'text-[#C9A84C]'}`}>
              <Megaphone size={14} /> Tareas, avisos y reuniones
            </button>
          </div>
        </div>

        <section className="mt-4 space-y-3">
          {cargando && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#C9A84C]" /></div>}
          {!cargando && vista === 'comunicar' && <Comunicar agentes={agentes} />}
          {!cargando && agentes.length === 0 && vista !== 'comunicar' && (
            <p className="text-[#8B96A5] text-center py-16">Aún no hay agentes. Comparte el enlace de alta para empezar.</p>
          )}
          {!cargando && vista === 'lista' && lista.map(a => <Fila key={a.id} a={a} />)}
          {!cargando && vista === 'arbol' && agentes.length > 0 && (
            <div className={`${card} p-5`}>
              <p className="text-[#C9A84C] font-medium mb-2">GROUP 360</p>
              <Arbol padre="raiz" nivel={1} />
            </div>
          )}
        </section>
      </div>

      {firmando && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setFirmando(null)}>
          <div className="w-full max-w-lg rounded-2xl bg-[#161D26] border border-white/10 p-6" onClick={e => e.stopPropagation()}>
            <p className="text-white text-lg font-semibold">Firmar por GROUP 360</p>
            <p className="text-sm text-[#8B96A5] mt-1">
              Acuerdo Agente 360 de <b className="text-white">{firmando.nombre}</b>, firmado por el agente el{' '}
              {contratos[firmando.id]?.agente ? new Date(contratos[firmando.id].agente!).toLocaleString('es-ES') : ''}.
            </p>
            <button onClick={() => descargarFirmado(firmando)} className="text-sm text-[#C9A84C] underline mt-2">Revisar el contrato antes de firmar</button>
            <label className="block text-sm text-[#8B96A5] mt-4">Firma en nombre de GRUPO 360 INICIATIVAS S.L.
              <input value={firmante} onChange={e => setFirmante(e.target.value)} className="mt-1 w-full bg-[#0F1419] border border-white/10 rounded-lg px-3 py-2 text-white" />
            </label>
            <div className="mt-4"><FirmaPad onChange={setFirmaG360} /></div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setFirmando(null)} className="flex-1 rounded-lg border border-white/10 text-white py-2.5">Cancelar</button>
              <button onClick={contrafirmar} disabled={!firmaG360 || enviandoFirma}
                className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-[#1FA67A] text-white font-semibold py-2.5 disabled:opacity-50">
                {enviandoFirma && <Loader2 size={15} className="animate-spin" />} Firmar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
