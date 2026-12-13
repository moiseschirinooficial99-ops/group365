import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { codigoInvitacion } from '@/lib/equipoServer'
import { ESTADOS_AGENTE } from '@/lib/equipo'

// GET — todos los agentes + código del enlace de alta
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const { data, error } = await supabaseAdmin
    .from('agentes')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ agentes: data || [], codigo: codigoInvitacion() })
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
