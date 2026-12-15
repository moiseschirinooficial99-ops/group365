import { NextRequest, NextResponse } from 'next/server'
import { isAdmin } from '@/lib/adminAuth'
import { agenteDesdeRequest } from '@/lib/equipoServer'
import { leerFoto } from '@/lib/fotosAgente'

// GET — foto de un agente: solo para el equipo y el panel
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new NextResponse(null, { status: 404 })
  if (!isAdmin(req) && !(await agenteDesdeRequest(req))) return new NextResponse(null, { status: 401 })
  const foto = await leerFoto(params.id)
  if (!foto) return new NextResponse(null, { status: 404 })
  return new NextResponse(foto, {
    headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' },
  })
}
