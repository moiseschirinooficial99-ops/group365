import { NextRequest, NextResponse } from 'next/server'
import type Anthropic from '@anthropic-ai/sdk'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { preguntarAsistente } from '@/lib/asistente'

export const maxDuration = 120

// Chat del asistente del panel. El historial lo guarda la pantalla y llega entero en cada pregunta.
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized()
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Falta ANTHROPIC_API_KEY en Vercel' }, { status: 500 })

  const b = await req.json().catch(() => ({})) as { mensajes?: Array<{ role: string; content: string }> }
  const mensajes = (b.mensajes || [])
    .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
    .map(m => ({ role: m.role, content: m.content.slice(0, 8000) })) as Anthropic.MessageParam[]
  if (!mensajes.length || mensajes[mensajes.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Falta la pregunta' }, { status: 400 })
  }
  try {
    return NextResponse.json({ respuesta: await preguntarAsistente(mensajes) })
  } catch (e: any) {
    console.error('Asistente:', e?.message)
    return NextResponse.json({ error: 'El asistente no ha podido responder. Prueba otra vez.' }, { status: 500 })
  }
}
