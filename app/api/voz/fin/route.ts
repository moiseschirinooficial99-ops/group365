import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { sendTelegramNotification } from '@/lib/notifications'
import { firmaWebhookValida } from '@/lib/voz'
import { aplicarResultado, buscarContactoDeLlamada, llamadaNoContestada } from '@/lib/campanas'

// Webhook "post-call" de ElevenLabs: al colgar, guarda el resumen en el lead y avisa por Telegram.
export async function POST(req: NextRequest) {
  const raw = await req.text()
  if (!firmaWebhookValida(raw, req.headers.get('elevenlabs-signature'))) {
    return NextResponse.json({ error: 'Firma no válida' }, { status: 401 })
  }
  const evento = JSON.parse(raw)
  const d = evento?.data || {}
  const vars = d.conversation_initiation_client_data?.dynamic_variables || {}

  // Llamada de campaña que no llegó a conectar (no contesta, ocupado, buzón…).
  if (evento?.type === 'call_initiation_failure') {
    const c = await buscarContactoDeLlamada(d.conversation_id, vars.contacto_id)
    if (c) await llamadaNoContestada(c, `No conectó: ${d.failure_reason || 'sin motivo'}`)
    return NextResponse.json({ ok: true })
  }
  if (evento?.type !== 'post_call_transcription') return NextResponse.json({ ok: true })
  const telefono: string = vars.system__called_number || d.metadata?.phone_call?.external_number || ''
  const resumen: string = d.analysis?.transcript_summary || 'Sin resumen'
  const datos = d.analysis?.data_collection_results || {}
  const valor = (k: string) => datos[k]?.value ?? null
  const temperatura = valor('temperatura') || 'sin dato'
  const segundos = Math.round(d.metadata?.call_duration_secs || 0)

  // Llamada de una campaña: el resultado va a la campaña y al CRM (lib/campanas.ts).
  const contacto = await buscarContactoDeLlamada(d.conversation_id, vars.contacto_id)
  if (contacto) {
    const habloCliente = (d.transcript || []).some((t: any) => t.role === 'user' && String(t.message || '').trim())
    if (!habloCliente || segundos < 8) {
      await llamadaNoContestada(contacto, 'Contestador o colgó sin hablar')
    } else {
      await aplicarResultado(contacto, {
        resultado: valor('resultado'), tipo: valor('tipo'), temperatura: valor('temperatura'),
        zona: valor('zona'), presupuesto: valor('presupuesto'), fecha_rellamada: valor('fecha_rellamada'),
        nombre: valor('nombre'), resumen, segundos,
      })
    }
    console.log('VOZ campaña fin', d.conversation_id, segundos)
    return NextResponse.json({ ok: true })
  }

  const transcripcion = (d.transcript || [])
    .map((t: any) => `${t.role === 'agent' ? 'Alejandra' : 'Cliente'}: ${t.message || ''}`)
    .join('\n').slice(0, 20000)

  const digitos = telefono.replace(/\D/g, '').slice(-9)
  if (digitos.length === 9) {
    const { data } = await supabaseAdmin.from('leads').select('id, notes')
      .ilike('phone', `%${digitos}%`).order('created_at', { ascending: false }).limit(1)
    const lead = data?.[0]
    if (lead) {
      const nota = `📞 Llamada con Alejandra (${segundos}s, ${temperatura}): ${resumen}`
      await supabaseAdmin.from('leads').update({
        notes: [lead.notes, nota].filter(Boolean).join('\n\n').slice(0, 10000),
        last_contact_at: new Date().toISOString(),
      }).eq('id', lead.id)
    }
  }

  await sendTelegramNotification(
    `📞 <b>Llamada terminada</b> (${segundos}s) — ${temperatura}\n👤 ${vars.nombre || 'sin nombre'} ${telefono}\n` +
    `${valor('operacion') ? `🔑 ${valor('operacion')} · ` : ''}${valor('zona') || ''} ${valor('presupuesto') ? `· 💶 ${valor('presupuesto')}` : ''}\n\n📝 ${resumen}`
  ).catch(() => {})

  console.log('VOZ fin', d.conversation_id, segundos, transcripcion.length)
  return NextResponse.json({ ok: true })
}
