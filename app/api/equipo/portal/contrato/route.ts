import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { agenteDesdeRequest } from '@/lib/equipoServer'
import { datosContrato, pdfContratoFirmado, TIPO_CONTRATO_AGENTE, type ContratoFirmado } from '@/lib/firmaContrato'
import { generateContractPdf } from '@/lib/pdf'

// GET — su Acuerdo Agente 360: el firmado si ya existe; si no, para leerlo antes de firmar.
// ?ver=1 lo abre en el navegador en lugar de descargarlo.
export async function GET(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
  const { data: firmado } = await supabaseAdmin.from('agente_contratos').select('*').eq('agente_id', a.id).maybeSingle()
  const pdf = firmado
    ? await pdfContratoFirmado(firmado as ContratoFirmado)
    : await generateContractPdf({ tipo: TIPO_CONTRATO_AGENTE, datos: datosContrato(a) })
  const nombre = a.nombre.normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase()
  const ver = new URL(req.url).searchParams.get('ver') === '1'
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${ver ? 'inline' : 'attachment'}; filename="acuerdo-agente-360-${nombre}${firmado ? '-firmado' : ''}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
