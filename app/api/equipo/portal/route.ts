import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { agenteDesdeRequest, codigoInvitacion, PORTAL_COOKIE, SITE } from '@/lib/equipoServer'
import { FORMACION_PASOS, OBJETIVOS, OBJETIVOS_POR_DEFECTO } from '@/lib/equipo'
import { fotosAgentes } from '@/lib/fotosAgente'
import { sendTelegramNotification } from '@/lib/notifications'

const noAutorizado = () => NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })

// GET — todo lo que ve el agente en su portal
export async function GET(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return noAutorizado()

  const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
  const ahora = new Date(Date.now() - 3 * 3600e3).toISOString()

  const [tareas, avisos, reuniones, clientes, referidos, mentorAg, contrato, acceso, fotos] = await Promise.all([
    supabaseAdmin.from('agente_tareas').select('*').eq('agente_id', a.id).neq('estado', 'cancelada')
      .order('estado', { ascending: false }).order('fecha_limite', { ascending: true, nullsFirst: false }).limit(100),
    supabaseAdmin.from('equipo_avisos').select('*').or(`agente_id.is.null,agente_id.eq.${a.id}`)
      .order('created_at', { ascending: false }).limit(10),
    supabaseAdmin.from('equipo_reuniones').select('*').gte('fecha', ahora)
      .or(`agente_ids.is.null,agente_ids.cs.{${a.id}}`).order('fecha').limit(10),
    supabaseAdmin.from('agente_clientes').select('*').eq('agente_id', a.id).order('created_at', { ascending: false }).limit(100),
    supabaseAdmin.from('agentes').select('id, nombre, estado, created_at').eq('referido_por', a.id).neq('estado', 'baja'),
    a.referido_por ? supabaseAdmin.from('agentes').select('nombre').eq('id', a.referido_por).single() : Promise.resolve({ data: null }),
    supabaseAdmin.from('agente_contratos').select('firmado_agente_at, firmado_g360_at, firmante_g360').eq('agente_id', a.id).maybeSingle(),
    supabaseAdmin.from('agente_accesos').select('clave_hash').eq('agente_id', a.id).maybeSingle(),
    fotosAgentes().catch(() => ({} as Record<string, string>)),
  ])

  // Progreso del mes: tareas hechas por tipo + clientes subidos
  const hechasMes = (tareas.data || []).filter((t: any) => t.estado === 'hecha' && t.completed_at && t.completed_at >= inicioMes)
  const objetivos = OBJETIVOS.map(o => ({
    id: o.id,
    label: o.label,
    meta: Number(a.objetivos?.[o.id] ?? OBJETIVOS_POR_DEFECTO[o.id]),
    hecho: o.tipo
      ? hechasMes.filter((t: any) => t.tipo === o.tipo).length
      : (clientes.data || []).filter((c: any) => c.created_at >= inicioMes).length,
  }))

  return NextResponse.json({
    agente: {
      id: a.id, foto: fotos[a.id] || null, nombre: a.nombre, email: a.email, telefono: a.telefono, zona: a.zona, estado: a.estado,
      autonomo: a.autonomo, mentor: a.mentor || null, dni: a.dni || '', domicilio: a.domicilio || '', formacion: a.formacion || {}, created_at: a.created_at,
      le_trajo: (mentorAg as any)?.data?.nombre || 'GROUP 360',
    },
    contrato: contrato.data || null,
    tareas: tareas.data || [],
    avisos: avisos.data || [],
    reuniones: reuniones.data || [],
    clientes: clientes.data || [],
    referidos: (referidos.data || []).map((x: any) => ({ nombre: x.nombre, estado: x.estado, foto: fotos[x.id] || null })),
    objetivos,
    tiene_clave: acceso.error ? null : !!acceso.data?.clave_hash, // solo sí/no: el hash no sale nunca
    enlace_referido: `${SITE}/equipo/unete?c=${encodeURIComponent(codigoInvitacion())}&r=${a.id}`,
  })
}

// PATCH — marcar tarea hecha (con resultado) o un paso de formación
export async function PATCH(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return noAutorizado()
  const body = await req.json().catch(() => ({}))

  if (body.tarea_id) {
    const hecha = body.estado !== 'pendiente'
    const { data, error } = await supabaseAdmin.from('agente_tareas')
      .update({
        estado: hecha ? 'hecha' : 'pendiente',
        resultado: body.resultado ? String(body.resultado).slice(0, 1000) : null,
        completed_at: hecha ? new Date().toISOString() : null,
      })
      .eq('id', body.tarea_id).eq('agente_id', a.id).select().single()
    if (error || !data) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 400 })
    if (hecha) {
      sendTelegramNotification(
        `✅ <b>${a.nombre}</b> completó: ${data.titulo}${data.resultado ? `\nResultado: ${data.resultado}` : ''}`,
      ).catch(() => {})
    }
    return NextResponse.json(data)
  }

  if (body.paso && FORMACION_PASOS.some(p => p.id === body.paso)) {
    const formacion = { ...(a.formacion || {}) }
    if (body.hecho) formacion[body.paso] = new Date().toISOString()
    else delete formacion[body.paso]
    const { error } = await supabaseAdmin.from('agentes').update({ formacion }).eq('id', a.id)
    if (error) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 })
    return NextResponse.json({ formacion })
  }

  return NextResponse.json({ error: 'Nada que cambiar' }, { status: 400 })
}

// DELETE — cerrar sesión en este dispositivo
export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set({ name: PORTAL_COOKIE, value: '', path: '/', maxAge: 0 })
  return res
}
