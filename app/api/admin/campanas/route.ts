import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { GOALS, enHorarioDeLlamadas, HORARIO_TEXTO, importarContactos, type ContactoImport } from '@/lib/campanas'

export const maxDuration = 60

// Lista de campañas con el recuento de contactos por estado.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const { data: campanas, error } = await supabaseAdmin.from('call_campaigns').select('*').order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { data: contactos } = await supabaseAdmin.from('call_contacts').select('campaign_id, status').limit(50000)
  const stats: Record<string, Record<string, number>> = {}
  for (const c of contactos || []) {
    stats[c.campaign_id] ||= {}
    stats[c.campaign_id][c.status] = (stats[c.campaign_id][c.status] || 0) + 1
  }
  return NextResponse.json({
    campanas: (campanas || []).map((c: any) => ({ ...c, stats: stats[c.id] || {} })),
    enHorario: enHorarioDeLlamadas(),
    horario: HORARIO_TEXTO,
    configurada: !!process.env.ELEVENLABS_API_KEY && !!(process.env.ELEVENLABS_CAMPANA_PHONE_ID || process.env.ELEVENLABS_PHONE_ID),
    numeroPropio: !!process.env.ELEVENLABS_CAMPANA_PHONE_ID,
  })
}

// Crear campaña e importar su base de datos.
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const b = await req.json().catch(() => ({})) as {
    name?: string; goal?: string; motive?: string; first_channel?: string; consent_origin?: string; consent_ok?: boolean; contactos?: ContactoImport[]
  }
  const name = String(b.name || '').trim().slice(0, 80)
  const goal = (b.goal && b.goal in GOALS ? b.goal : 'publicidad')
  const origen = String(b.consent_origin || '').trim().slice(0, 200)
  if (!name) return NextResponse.json({ error: 'Pon un nombre a la campaña' }, { status: 400 })
  if (!origen || !b.consent_ok) {
    return NextResponse.json({ error: 'Indica de dónde salen los contactos y confirma que han dado su consentimiento o son clientes con relación previa' }, { status: 400 })
  }
  if (!Array.isArray(b.contactos) || b.contactos.length === 0) return NextResponse.json({ error: 'La lista está vacía' }, { status: 400 })
  if (b.contactos.length > 20000) return NextResponse.json({ error: 'Máximo 20.000 contactos por campaña' }, { status: 400 })

  const { data: camp, error } = await supabaseAdmin.from('call_campaigns').insert({
    name, goal, motive: String(b.motive || '').trim().slice(0, 300) || null, consent_origin: origen, status: 'pausada',
    first_channel: b.first_channel === 'llamada' ? 'llamada' : 'whatsapp',
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  try {
    const r = await importarContactos(camp.id, b.contactos)
    return NextResponse.json({ ok: true, campana: camp, ...r })
  } catch (e: any) {
    await supabaseAdmin.from('call_campaigns').delete().eq('id', camp.id)
    return NextResponse.json({ error: `No se pudo importar: ${e.message}` }, { status: 500 })
  }
}
