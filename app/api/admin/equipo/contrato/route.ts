import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { firmaValida, ipDe, pdfContratoFirmado, REPRESENTANTE_G360, type ContratoFirmado } from '@/lib/firmaContrato'
import { whatsappAviso } from '@/lib/equipoServer'
import type { Agente } from '@/lib/equipo'

// GET ?agente=<id> — PDF firmado (con la página de firmas y evidencias)
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const id = new URL(req.url).searchParams.get('agente')
  const { data: c } = await supabaseAdmin.from('agente_contratos').select('*').eq('agente_id', id).maybeSingle()
  if (!c) return NextResponse.json({ error: 'Este agente aún no ha firmado' }, { status: 404 })
  const pdf = await pdfContratoFirmado(c as ContratoFirmado)
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="acuerdo-agente-360-firmado-${String(id).slice(0, 8)}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}

// POST — contrafirma de GROUP 360 { agente_id, firma, firmante }
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const b = await req.json().catch(() => ({}))
  if (!b.agente_id || !firmaValida(b.firma)) return NextResponse.json({ error: 'Falta la firma' }, { status: 400 })
  const { data: c } = await supabaseAdmin.from('agente_contratos').select('id, firmado_g360_at').eq('agente_id', b.agente_id).maybeSingle()
  if (!c) return NextResponse.json({ error: 'El agente aún no ha firmado' }, { status: 400 })
  if (c.firmado_g360_at) return NextResponse.json({ error: 'Ya está firmado por GROUP 360' }, { status: 409 })

  const { error } = await supabaseAdmin.from('agente_contratos').update({
    firma_g360: b.firma,
    firmante_g360: String(b.firmante || REPRESENTANTE_G360).slice(0, 120),
    firmado_g360_at: new Date().toISOString(),
    g360_ip: ipDe(req),
  }).eq('id', c.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Marca el paso "Firma del Acuerdo" de su formación y le avisa por WhatsApp
  const { data: ag } = await supabaseAdmin.from('agentes').select('*').eq('id', b.agente_id).single()
  if (ag) {
    const formacion = { ...(ag.formacion || {}), contrato: new Date().toISOString() }
    await supabaseAdmin.from('agentes').update({ formacion }).eq('id', ag.id)
    await whatsappAviso(ag as Agente, 'tu Acuerdo Agente 360 ya está firmado por las dos partes; puedes descargarlo en tu portal').catch(() => false)
  }
  return NextResponse.json({ ok: true })
}

// DELETE ?agente=<id> — anula la firma (p. ej. datos equivocados) para que vuelva a firmar
export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  const id = new URL(req.url).searchParams.get('agente')
  if (!id) return NextResponse.json({ error: 'Falta el agente' }, { status: 400 })
  const { error } = await supabaseAdmin.from('agente_contratos').delete().eq('agente_id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
