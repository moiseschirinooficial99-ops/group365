import { NextRequest, NextResponse } from 'next/server'
import { agenteDesdeRequest } from '@/lib/equipoServer'
import { FOTO_MAX, guardarFoto } from '@/lib/fotosAgente'
import { rateLimited } from '@/lib/leadInput'

// PUT (image/jpeg) — el agente pone o cambia su propia foto
export async function PUT(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
  if (rateLimited(`equipo-foto:${a.id}`, 15, 10 * 60 * 1000)) return NextResponse.json({ error: 'Demasiados cambios seguidos. Espera unos minutos.' }, { status: 429 })
  if (Number(req.headers.get('content-length') || 0) > FOTO_MAX) return NextResponse.json({ error: 'La foto pesa demasiado.' }, { status: 413 })
  const jpg = Buffer.from(await req.arrayBuffer())
  if (jpg.length > FOTO_MAX) return NextResponse.json({ error: 'La foto pesa demasiado.' }, { status: 413 })
  // Firma real del archivo JPEG, no lo que diga la cabecera
  if (jpg.length < 100 || jpg[0] !== 0xff || jpg[1] !== 0xd8 || jpg[2] !== 0xff) return NextResponse.json({ error: 'El archivo no es una foto válida.' }, { status: 400 })
  if (!(await guardarFoto(a.id, jpg))) return NextResponse.json({ error: 'No se pudo guardar la foto. Inténtalo de nuevo.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
