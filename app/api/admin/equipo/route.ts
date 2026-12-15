import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { codigoInvitacion, enlacePortal, whatsappBienvenida } from '@/lib/equipoServer'
import { fotosAgentes } from '@/lib/fotosAgente'
import { ESTADOS_AGENTE, FORMACION_PASOS, OBJETIVOS, type Agente } from '@/lib/equipo'

// GET — todos los agentes + código del enlace de alta
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const { data, error } = await supabaseAdmin
    .from('agentes')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const { data: firmas } = await supabaseAdmin.from('agente_contratos').select('agente_id, firmado_agente_at, firmado_g360_at')
  const contratos = Object.fromEntries((firmas || []).map((f: any) => [f.agente_id, { agente: f.firmado_agente_at, g360: f.firmado_g360_at }]))
  const fotos = await fotosAgentes().catch(() => ({}))
  return NextResponse.json({ agentes: data || [], codigo: codigoInvitacion(), contratos, fotos })
}

// PATCH — cambiar estado, notas o quién lo trajo
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const body = await req.json().catch(() => ({}))
  if (!body.id) return NextResponse.json({ error: 'Falta el id' }, { status: 400 })

  const cambios: Record<string, any> = {}
  if (body.estado !== undefined) {
    if (!ESTADOS_AGENTE.includes(body.estado)) return NextResponse.json({ error: 'Estado no válido' }, { status: 400 })
    cambios.estado = body.estado
    if (body.estado === 'formacion' || body.estado === 'activo') cambios.aprobado_at = new Date().toISOString()
  }
  if (body.notas !== undefined) cambios.notas = String(body.notas).slice(0, 2000)
  if (body.mentor !== undefined) cambios.mentor = body.mentor ? String(body.mentor).slice(0, 120) : null
  if (body.objetivos && typeof body.objetivos === 'object') {
    cambios.objetivos = Object.fromEntries(
      OBJETIVOS.map(o => [o.id, Math.max(0, Math.min(999, Number(body.objetivos[o.id]) || 0))]),
    )
  }
  if (body.formacion && typeof body.formacion === 'object') {
    cambios.formacion = Object.fromEntries(
      Object.entries(body.formacion).filter(([k, v]) => FORMACION_PASOS.some(p => p.id === k) && typeof v === 'string'),
    )
  }
  if (body.referido_por !== undefined) {
    if (body.referido_por === body.id) return NextResponse.json({ error: 'No puede referirse a sí mismo' }, { status: 400 })
    // Evita ciclos: el nuevo referente no puede colgar (directa o indirectamente) de este agente
    let actual: string | null = body.referido_por || null
    for (let i = 0; actual && i < 50; i++) {
      if (actual === body.id) return NextResponse.json({ error: 'Eso crearía un círculo en quién trajo a quién' }, { status: 400 })
      const { data: padre } = await supabaseAdmin.from('agentes').select('referido_por').eq('id', actual).single()
      actual = padre?.referido_por || null
    }
    cambios.referido_por = body.referido_por || null
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ error: 'Nada que cambiar' }, { status: 400 })

  // Al aprobar no se pisa la fecha de aprobación original
  if (cambios.aprobado_at) {
    const { data: prev } = await supabaseAdmin.from('agentes').select('aprobado_at').eq('id', body.id).single()
    if (prev?.aprobado_at) delete cambios.aprobado_at
  }

  const { data, error } = await supabaseAdmin.from('agentes').update(cambios).eq('id', body.id).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// POST — acciones sobre el enlace personal del portal
//   { id, accion: 'enlace' }   → devuelve su enlace para copiarlo
//   { id, accion: 'enviar' }   → le manda la bienvenida por WhatsApp con el botón a su portal
//   { id, accion: 'renovar' }  → invalida el enlace anterior (móvil perdido, baja…)
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const body = await req.json().catch(() => ({}))
  const { data: a } = await supabaseAdmin.from('agentes').select('*').eq('id', body.id).single()
  if (!a) return NextResponse.json({ error: 'Agente no encontrado' }, { status: 404 })
  let agente = a as Agente

  if (body.accion === 'renovar') {
    const { data } = await supabaseAdmin.from('agentes')
      .update({ portal_version: (agente.portal_version || 1) + 1 }).eq('id', agente.id).select().single()
    agente = data as Agente
  }
  if (body.accion === 'enviar') {
    const plantilla = await whatsappBienvenida(agente)
    return NextResponse.json({ ok: true, enlace: enlacePortal(agente), plantilla })
  }
  return NextResponse.json({ ok: true, enlace: enlacePortal(agente) })
}
