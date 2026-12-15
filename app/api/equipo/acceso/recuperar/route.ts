import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { whatsappAviso } from '@/lib/equipoServer'
import { clientIp, rateLimited } from '@/lib/leadInput'
import type { Agente } from '@/lib/equipo'

const ESPERA_MIN = 10

// POST { email } — manda al WhatsApp del agente un enlace para entrar y poner otra contraseña.
// La respuesta es siempre la misma: no dice si el correo está en el equipo.
export async function POST(req: NextRequest) {
  if (rateLimited(`equipo-recuperar:${clientIp(req.headers)}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Espera 15 minutos.' }, { status: 429 })
  }
  const body = await req.json().catch(() => ({}))
  const email = String(body?.email || '').trim().toLowerCase().slice(0, 160)
  const ok = NextResponse.json({ ok: true })
  if (!email) return ok

  const { data: a } = await supabaseAdmin.from('agentes').select('*').eq('email', email).maybeSingle()
  if (!a || a.estado === 'baja') return ok
  const { data: acceso } = await supabaseAdmin.from('agente_accesos').select('recuperacion_at').eq('agente_id', a.id).maybeSingle()
  if (acceso?.recuperacion_at && Date.now() - new Date(acceso.recuperacion_at).getTime() < ESPERA_MIN * 60 * 1000) return ok

  const { error } = await supabaseAdmin.from('agente_accesos')
    .upsert({ agente_id: a.id, recuperacion_at: new Date().toISOString() }, { onConflict: 'agente_id' })
  if (error) return ok // sin control de repetición no se envía nada
  await whatsappAviso(a as Agente, 'has pedido recuperar tu acceso. Entra con el botón y crea una contraseña nueva').catch(() => false)
  return ok
}
