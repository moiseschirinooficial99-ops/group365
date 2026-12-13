import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { destinatarios, whatsappAviso } from '@/lib/equipoServer'
import { enviarAudioNicol } from '@/lib/nicolAudio'
import { TIPOS_TAREA, TIPO_TAREA_LABEL } from '@/lib/equipo'

// Panel de José Luis y Moisés: tareas, avisos y reuniones para el equipo.
// Cada envío queda en el portal del agente y le llega aviso por WhatsApp.

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const [tareas, avisos, reuniones] = await Promise.all([
    supabaseAdmin.from('agente_tareas').select('*').order('created_at', { ascending: false }).limit(300),
    supabaseAdmin.from('equipo_avisos').select('*').order('created_at', { ascending: false }).limit(50),
    supabaseAdmin.from('equipo_reuniones').select('*').gte('fecha', new Date(Date.now() - 7 * 864e5).toISOString()).order('fecha').limit(50),
  ])
  return NextResponse.json({ tareas: tareas.data || [], avisos: avisos.data || [], reuniones: reuniones.data || [] })
}

const base = {
  agente_ids: z.array(z.string().uuid()).nullable().optional(), // null/vacío = todo el equipo
  creado_por: z.string().trim().max(60).optional().default('GROUP 360'),
  whatsapp: z.boolean().default(true),
}
const Envio = z.discriminatedUnion('clase', [
  z.object({
    clase: z.literal('tarea'), ...base,
    tipo: z.enum(TIPOS_TAREA), titulo: z.string().trim().min(3).max(160), detalle: z.string().trim().max(2000).optional(),
    cliente_nombre: z.string().trim().max(120).optional(), cliente_telefono: z.string().trim().max(30).optional(),
    fecha_limite: z.string().datetime({ offset: true }).nullable().optional(),
  }),
  z.object({
    clase: z.literal('aviso'), ...base,
    titulo: z.string().trim().min(3).max(160), mensaje: z.string().trim().max(2000).optional(),
    audio_nicol: z.boolean().default(false),
  }),
  z.object({
    clase: z.literal('reunion'), ...base,
    titulo: z.string().trim().min(3).max(160), descripcion: z.string().trim().max(2000).optional(),
    fecha: z.string().datetime({ offset: true }), duracion_min: z.number().int().min(10).max(480).default(60),
    meet_url: z.string().trim().url().max(300).optional().or(z.literal('')),
  }),
])

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  let e: z.infer<typeof Envio>
  try {
    e = Envio.parse(await req.json())
  } catch (err: any) {
    return NextResponse.json({ error: 'Revisa los campos del formulario', detalle: err?.issues?.[0]?.message }, { status: 400 })
  }
  const ids = e.agente_ids && e.agente_ids.length ? e.agente_ids : null
  const agentes = await destinatarios(ids)
  if (!agentes.length) return NextResponse.json({ error: 'No hay agentes destinatarios (¿están en formación o activos?)' }, { status: 400 })

  let novedad = ''
  if (e.clase === 'tarea') {
    const filas = agentes.map(a => ({
      agente_id: a.id, tipo: e.tipo, titulo: e.titulo, detalle: e.detalle || null,
      cliente_nombre: e.cliente_nombre || null, cliente_telefono: e.cliente_telefono || null,
      fecha_limite: e.fecha_limite || null, creado_por: e.creado_por,
    }))
    const { error } = await supabaseAdmin.from('agente_tareas').insert(filas)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    novedad = `nueva tarea de ${e.creado_por} (${TIPO_TAREA_LABEL[e.tipo].replace(/^\S+\s/, '').toLowerCase()}): ${e.titulo}${e.fecha_limite ? `, para el ${fechaCorta(e.fecha_limite)}` : ''}`
  } else if (e.clase === 'aviso') {
    const filas = ids ? agentes.map(a => ({ agente_id: a.id, titulo: e.titulo, mensaje: e.mensaje || null, creado_por: e.creado_por }))
      : [{ agente_id: null, titulo: e.titulo, mensaje: e.mensaje || null, creado_por: e.creado_por }]
    const { error } = await supabaseAdmin.from('equipo_avisos').insert(filas)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    novedad = `aviso de ${e.creado_por}: ${e.titulo}`
  } else {
    const { error } = await supabaseAdmin.from('equipo_reuniones').insert({
      titulo: e.titulo, descripcion: e.descripcion || null, fecha: e.fecha, duracion_min: e.duracion_min,
      meet_url: e.meet_url || null, agente_ids: ids, creado_por: e.creado_por,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    novedad = `reunión "${e.titulo}" el ${fechaCorta(e.fecha)}${e.meet_url ? ' por Google Meet' : ''}`
  }

  // WhatsApp a cada agente (plantilla con botón a su portal)
  let enviados = 0, audios = 0
  if (e.whatsapp) {
    for (const a of agentes) {
      if (await whatsappAviso(a, novedad).catch(() => false)) enviados++
      if (e.clase === 'aviso' && e.audio_nicol) {
        const texto = `Hola ${a.nombre.split(/\s+/)[0]}, te habla Nicol de GROUP 360. ${e.titulo}. ${e.mensaje || ''}`
        if (await enviarAudioNicol(a.telefono, texto).catch(() => false)) audios++
      }
    }
  }
  return NextResponse.json({ ok: true, destinatarios: agentes.length, whatsapp_plantilla: enviados, audios })
}

// PATCH — cancelar o reabrir una tarea
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const b = await req.json().catch(() => ({}))
  if (!b.tarea_id || !['pendiente', 'hecha', 'cancelada'].includes(b.estado)) {
    return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 })
  }
  const { data, error } = await supabaseAdmin.from('agente_tareas')
    .update({ estado: b.estado, completed_at: b.estado === 'hecha' ? new Date().toISOString() : null })
    .eq('id', b.tarea_id).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// DELETE ?reunion=<id> — anular una reunión
export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const id = new URL(req.url).searchParams.get('reunion')
  if (!id) return NextResponse.json({ error: 'Falta la reunión' }, { status: 400 })
  const { error } = await supabaseAdmin.from('equipo_reuniones').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
