import { NextRequest, NextResponse } from 'next/server'
import { isAdmin, unauthorized } from '@/lib/adminAuth'
import { preguntarAsistente } from '@/lib/asistente'
import { sendTelegramNotification } from '@/lib/notifications'

export const maxDuration = 120

// Parte de la mañana del asistente, por Telegram (cron de Vercel de lunes a sábado)
// o a mano desde el panel (?enviar=0 solo lo devuelve, sin mandarlo).
function autorizado(req: NextRequest) {
  const s = process.env.CRON_SECRET
  return (!!s && req.headers.get('authorization') === `Bearer ${s}`) || isAdmin(req)
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return unauthorized()
  try {
    const texto = await preguntarAsistente([{
      role: 'user',
      content: 'Prepara el parte de esta mañana para el equipo: usa parte_del_dia y dame como máximo 12 líneas, por prioridad, con lo que hay que hacer hoy (mensajes por contestar, citas, leads, campañas, marketing). Sin markdown de tablas; viñetas con "•".',
    }])
    if (req.nextUrl.searchParams.get('enviar') !== '0') {
      const seguro = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      await sendTelegramNotification(`🤖 <b>Parte del día — GROUP 360</b>\n\n${seguro}`)
    }
    return NextResponse.json({ ok: true, texto })
  } catch (e: any) {
    console.error('Parte asistente:', e?.message)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
