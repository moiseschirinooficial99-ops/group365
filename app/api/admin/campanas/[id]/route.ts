import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { enviarTandaWhatsApp, importarContactos, lanzarTanda } from '@/lib/campanas'

export const maxDuration = 60

type Ctx = { params: { id: string } }

// Contactos de la campaña (filtrables por estado).
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!isAdmin(req)) return unauthorized()
  const estado = req.nextUrl.searchParams.get('estado')
  let q = supabaseAdmin.from('call_contacts').select('*').eq('campaign_id', params.id)
  if (estado && estado !== 'todos') q = q.eq('status', estado)
  const { data, error } = await q.order('last_call_at', { ascending: false, nullsFirst: false }).limit(500)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data || [])
}

// Acciones: activar | pausar | terminar | tanda (llamar a los siguientes) | importar (añadir más contactos).
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!isAdmin(req)) return unauthorized()
  const b = await req.json().catch(() => ({})) as { accion?: string; cuantos?: number; contactos?: any[] }

  if (b.accion === 'activar' || b.accion === 'pausar' || b.accion === 'terminar') {
    const status = { activar: 'activa', pausar: 'pausada', terminar: 'terminada' }[b.accion]
    const { error } = await supabaseAdmin.from('call_campaigns').update({ status }).eq('id', params.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, status })
  }

  if (b.accion === 'tanda') {
    const cuantos = Math.min(10, Math.max(1, Number(b.cuantos) || 3))
    try {
      const { data: camp } = await supabaseAdmin.from('call_campaigns').select('first_channel').eq('id', params.id).single()
      const wa = camp?.first_channel === 'whatsapp' ? await enviarTandaWhatsApp(params.id, cuantos * 7) : null
      const ll = await lanzarTanda(params.id, cuantos)
      return NextResponse.json({
        lanzadas: ll.lanzadas, enviados: wa?.enviados || 0,
        motivo: [wa && (wa.enviados ? `💬 ${wa.enviados} WhatsApp enviados` : wa.motivo), ll.lanzadas ? null : ll.motivo].filter(Boolean).join(' · ') || null,
      })
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 500 })
    }
  }

  if (b.accion === 'importar' && Array.isArray(b.contactos)) {
    try {
      return NextResponse.json({ ok: true, ...(await importarContactos(params.id, b.contactos.slice(0, 20000))) })
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 500 })
    }
  }

  return NextResponse.json({ error: 'Acción no válida' }, { status: 400 })
}
