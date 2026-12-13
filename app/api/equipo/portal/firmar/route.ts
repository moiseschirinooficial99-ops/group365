import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { agenteDesdeRequest } from '@/lib/equipoServer'
import { datosContrato, firmaValida, hashDocumento, ipDe, TIPO_CONTRATO_AGENTE } from '@/lib/firmaContrato'
import { sendTelegramNotification } from '@/lib/notifications'
import type { Agente } from '@/lib/equipo'

const Firma = z.object({
  firma: z.string(),
  nombre: z.string().trim().min(5).max(120),
  dni: z.string().trim().min(6).max(20),
  domicilio: z.string().trim().min(8).max(200),
  acepto: z.literal(true),
})

// POST — el agente firma su Acuerdo Agente 360 desde su portal
export async function POST(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
  let b: z.infer<typeof Firma>
  try {
    b = Firma.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Completa nombre, DNI/NIE, domicilio, la firma y marca que aceptas.' }, { status: 400 })
  }
  if (!firmaValida(b.firma)) return NextResponse.json({ error: 'La firma está vacía o no es válida. Fírmala de nuevo.' }, { status: 400 })

  const { data: previo } = await supabaseAdmin.from('agente_contratos').select('id').eq('agente_id', a.id).maybeSingle()
  if (previo) return NextResponse.json({ error: 'Tu contrato ya está firmado.' }, { status: 409 })

  // Se actualizan DNI y domicilio con lo que confirma al firmar
  const dni = b.dni.toUpperCase().replace(/\s/g, '')
  const { data: ag } = await supabaseAdmin.from('agentes').update({ dni, domicilio: b.domicilio }).eq('id', a.id).select().single()
  const agente = (ag || { ...a, dni, domicilio: b.domicilio }) as Agente

  const datos = datosContrato(agente)
  const { data, error } = await supabaseAdmin.from('agente_contratos').insert({
    agente_id: a.id,
    tipo: TIPO_CONTRATO_AGENTE,
    datos_json: datos,
    doc_hash: hashDocumento(datos),
    firma_agente: b.firma,
    nombre_firmante_agente: b.nombre,
    agente_ip: ipDe(req),
    agente_ua: (req.headers.get('user-agent') || '').slice(0, 300),
  }).select('firmado_agente_at').single()
  if (error) return NextResponse.json({ error: 'No se pudo guardar la firma. Inténtalo de nuevo.' }, { status: 500 })

  await sendTelegramNotification(
    `✍️ <b>${a.nombre}</b> ha firmado su Acuerdo Agente 360.\nFalta la firma de GROUP 360: /admin/equipo`,
  ).catch(() => {})
  return NextResponse.json({ ok: true, firmado_agente_at: data.firmado_agente_at })
}
