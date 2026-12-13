import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { agenteDesdeRequest } from '@/lib/equipoServer'
import { normalizePhone, sendTelegramNotification } from '@/lib/notifications'

const Cliente = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: z.string().trim().max(20).optional().default(''),
  tipo: z.enum(['comprador', 'vendedor', 'inversor', 'alquiler']).default('comprador'),
  zona: z.string().trim().max(80).optional().default(''),
  notas: z.string().trim().max(1000).optional().default(''),
})
const TIPO_LEAD = { comprador: 'buyer', vendedor: 'seller', inversor: 'investor', alquiler: 'rental' } as const

// POST — el agente sube un cliente nuevo: entra al CRM a su nombre y avisa a José Luis
export async function POST(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
  let c: z.infer<typeof Cliente>
  try {
    c = Cliente.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Revisa los datos: el nombre es obligatorio.' }, { status: 400 })
  }
  const tel = c.telefono ? normalizePhone(c.telefono) : null

  const { data: lead } = await supabaseAdmin.from('leads').insert({
    name: c.nombre,
    phone: tel ? `+${tel}` : null,
    source: 'agente_360',
    status: 'new',
    type: TIPO_LEAD[c.tipo],
    message: `[Agente: ${a.nombre}] ${c.tipo}${c.zona ? ` · ${c.zona}` : ''}${c.notas ? ` — ${c.notas}` : ''}`,
  }).select('id').single()

  const { data, error } = await supabaseAdmin.from('agente_clientes').insert({
    agente_id: a.id,
    lead_id: lead?.id ? String(lead.id) : null,
    nombre: c.nombre,
    telefono: tel ? `+${tel}` : null,
    tipo: c.tipo,
    zona: c.zona || null,
    notas: c.notas || null,
  }).select().single()
  if (error) return NextResponse.json({ error: 'No se pudo guardar el cliente' }, { status: 500 })

  sendTelegramNotification(
    `🧲 <b>${a.nombre}</b> ha subido un cliente: ${c.nombre} (${c.tipo}${c.zona ? `, ${c.zona}` : ''})${tel ? `\n📱 +${tel}` : ''}${c.notas ? `\n📝 ${c.notas}` : ''}`,
  ).catch(() => {})
  return NextResponse.json(data)
}
