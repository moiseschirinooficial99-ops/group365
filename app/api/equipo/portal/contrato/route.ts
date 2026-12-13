import { NextRequest, NextResponse } from 'next/server'
import { agenteDesdeRequest } from '@/lib/equipoServer'
import { generateContractPdf } from '@/lib/pdf'

// GET — su Acuerdo Agente 360 con sus datos, en PDF
export async function GET(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
  const pdf = await generateContractPdf({
    tipo: 'acuerdo_agente',
    datos: {
      nombre_destinatario: a.nombre,
      email_destinatario: a.email,
      dni_agente: a.dni || '',
      domicilio_agente: a.domicilio || '',
      telefono_agente: `+${a.telefono}`,
    },
  })
  const nombre = a.nombre.normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase()
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="acuerdo-agente-360-${nombre}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
