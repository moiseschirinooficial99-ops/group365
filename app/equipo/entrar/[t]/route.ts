import { NextRequest, NextResponse } from 'next/server'
import { agenteDesdeToken, cookiePortal } from '@/lib/equipoServer'

// Enlace personal que llega por WhatsApp: deja al agente dentro de su portal.
export async function GET(req: NextRequest, { params }: { params: { t: string } }) {
  const token = decodeURIComponent(params.t || '')
  const agente = await agenteDesdeToken(token)
  const destino = new URL(agente ? '/equipo/portal' : '/equipo/portal?e=enlace', req.url)
  const res = NextResponse.redirect(destino)
  if (agente) res.cookies.set(cookiePortal(token))
  return res
}
