import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { codigoValido, cookiePortal, tokenPortal, whatsappBienvenida } from '@/lib/equipoServer'
import { CLAVE_MAX, CLAVE_MIN, guardarClave } from '@/lib/claveAgente'
import type { Agente } from '@/lib/equipo'
import { normalizePhone, sendTelegramNotification } from '@/lib/notifications'

// Alta pública de agentes desde el enlace de invitación (/equipo/unete?c=…).
// Sin el código correcto no devuelve ni guarda nada.

// GET — lista de agentes del equipo para elegir "quién te trajo"
export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams
  if (!codigoValido(params.get('c'))) {
    return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  }
  const { data, error } = await supabaseAdmin
    .from('agentes')
    .select('id, nombre')
    .in('estado', ['formacion', 'activo'])
    .order('nombre')
  if (error) return NextResponse.json({ error: 'No disponible' }, { status: 500 })
  const lista: { id: string; nombre: string }[] = data || []
  // ?r=<id>: enlace personal de un agente para traer a otros (aunque aún esté pendiente)
  const r = params.get('r')
  if (r && /^[0-9a-f-]{36}$/i.test(r) && !lista.some(a => a.id === r)) {
    const { data: inv } = await supabaseAdmin.from('agentes').select('id, nombre, estado').eq('id', r).single()
    if (inv && inv.estado !== 'baja') lista.push({ id: inv.id, nombre: inv.nombre })
  }
  return NextResponse.json(lista)
}

const Alta = z.object({
  c: z.string(),
  nombre: z.string().trim().min(3).max(120),
  dni: z.string().trim().max(20).optional().default(''),
  telefono: z.string().trim().min(9).max(20),
  email: z.string().trim().toLowerCase().email().max(160),
  clave: z.string().min(CLAVE_MIN).max(CLAVE_MAX),
  domicilio: z.string().trim().max(200).optional().default(''),
  zona: z.string().trim().max(80).optional().default(''),
  autonomo: z.boolean().default(false),
  experiencia: z.string().trim().max(500).optional().default(''),
  referido_por: z.string().uuid().nullable().optional(),
  web: z.string().optional(), // trampa anti-bots: las personas no lo ven
})

// POST — guarda el alta como "pendiente" y avisa por Telegram
export async function POST(req: NextRequest) {
  let body: z.infer<typeof Alta>
  try {
    body = Alta.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Revisa los datos: nombre, teléfono, email y una contraseña de 8 caracteres o más.' }, { status: 400 })
  }
  if (!codigoValido(body.c)) return NextResponse.json({ error: 'Enlace no válido' }, { status: 403 })
  if (body.web) return NextResponse.json({ ok: true }) // bot: fingimos éxito

  const telefono = normalizePhone(body.telefono)
  if (!telefono) return NextResponse.json({ error: 'Teléfono no válido' }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('agentes')
    .insert({
      nombre: body.nombre,
      dni: body.dni ? body.dni.toUpperCase() : null,
      telefono,
      email: body.email,
      domicilio: body.domicilio || null,
      zona: body.zona || null,
      autonomo: body.autonomo,
      experiencia: body.experiencia || null,
      referido_por: body.referido_por || null,
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Ese email ya está registrado en el equipo.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }, { status: 500 })
  }

  // Si fallara, el alta sigue adelante: el portal le pedirá crear la contraseña
  await guardarClave(data.id, body.clave).catch(() => false)

  let referente = 'GROUP 360'
  if (body.referido_por) {
    const { data: r } = await supabaseAdmin.from('agentes').select('nombre').eq('id', body.referido_por).single()
    if (r?.nombre) referente = r.nombre
  }
  await sendTelegramNotification(
    `🤝 <b>Nueva alta en el equipo</b><br>${body.nombre} · +${telefono}<br>Le trajo: ${referente}<br>Autónomo: ${body.autonomo ? 'sí' : 'no'}<br>Apruébalo en /admin/equipo`
      .replace(/<br>/g, '\n'),
  )

  // Bienvenida por WhatsApp con el botón a su portal (y audio de Nicol si lo pide)
  await whatsappBienvenida(data as Agente).catch(() => false)

  // Queda dentro de su portal en este mismo móvil
  const res = NextResponse.json({ ok: true, id: data.id })
  res.cookies.set(cookiePortal(tokenPortal(data as Agente)))
  return res
}
