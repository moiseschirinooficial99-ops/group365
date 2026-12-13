import { NextRequest, NextResponse } from 'next/server'
import { styleFor } from '@/lib/botKnowledge'
import { buildSystemPrompt, toWhatsAppFormat } from '@/lib/botPrompt'
import { supabaseAdmin } from '@/lib/supabase'
import { callAnthropic } from '@/app/api/anthropic'
import { sendTelegramNotification } from '@/lib/notifications'
import { config, WA_GRAPH_VERSION } from '@/lib/config'
import { safeEqual } from '@/lib/adminAuth'
import { fichaHablada, lanzarLlamada, pideLlamada, resumenChat } from '@/lib/voz'
import { marcarLlamadaCampana, opcionesLlamadaCampana, respuestaWhatsAppCampana } from '@/lib/campanas'
import { rateLimited } from '@/lib/leadInput'
import { audioClientesActivo, enviarAudioNicol, guionHablado, textoBienvenidaNicol, textoHablado } from '@/lib/nicolAudio'
import { enlacePortal, PAYLOAD_AUDIO_BIENVENIDA } from '@/lib/equipoServer'
import { buildTeamPrompt, QUIERE_UNIRSE } from '@/lib/teamPrompt'
import type { Agente, Reunion, Tarea } from '@/lib/equipo'


async function getWAToken(): Promise<string | null> {
  // Try Supabase first (auto-renewed token)
  try {
    const { data } = await supabaseAdmin
      .from('app_settings')
      .select('value, expires_at')
      .eq('key', 'whatsapp_token')
      .single()
    if (data?.value) {
      console.log('WA: using token from Supabase, expires:', data.expires_at)
      return data.value
    }
  } catch {}
  // Fallback to env var
  return process.env.WHATSAPP_TOKEN || null
}

async function sendWA(to: string, body: string): Promise<{ ok: boolean; error?: string }> {
  const token = await getWAToken()
  const phoneId = process.env.WHATSAPP_PHONE_ID
  if (!token || !phoneId) {
    console.error('WA SEND: missing token or phoneId', { hasToken: !!token, hasPhoneId: !!phoneId })
    return { ok: false, error: 'missing_credentials' }
  }

  const url = `https://graph.facebook.com/${WA_GRAPH_VERSION}/${phoneId}/messages`
  console.log('WA SEND →', { phoneId, to, bodyPreview: body.slice(0, 80) })

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
    })
    const json = await res.json()
    console.log('WA SEND response:', res.status, JSON.stringify(json))

    if (!res.ok) {
      const errCode = json?.error?.code
      const errMsg = json?.error?.message || 'unknown'
      if (res.status === 401 || errCode === 190) {
        await sendTelegramNotification(
          `🚨 <b>WhatsApp token expirado</b>\n\nGenera un nuevo token en Meta Business y actualiza WHATSAPP_TOKEN en Vercel.\n\nError: ${errMsg}`
        )
        return { ok: false, error: 'token_expired' }
      }
      return { ok: false, error: errMsg }
    }
    return { ok: true }
  } catch (e: any) {
    console.error('WA SEND exception:', e.message)
    return { ok: false, error: e.message }
  }
}

// ─────────────────────────────────────────────
// Suscripción de inversores a avisos de oportunidades
// ─────────────────────────────────────────────
const INVESTOR_PORTAL = 'https://www.group360iniciativas.com/inversores'

function digitsOnly(s: string): string {
  return (s || '').replace(/\D/g, '')
}

async function isRegisteredInvestor(from: string): Promise<{ registered: boolean; name?: string }> {
  const target = digitsOnly(from)
  try {
    const { data } = await supabaseAdmin
      .from('investors_private')
      .select('profiles(phone, name)')
      .eq('is_verified', true)
    for (const inv of data || []) {
      const p: any = Array.isArray(inv.profiles) ? inv.profiles[0] : inv.profiles
      const ph = digitsOnly(p?.phone || '')
      if (ph && (ph === target || ph.endsWith(target.slice(-9)) || target.endsWith(ph.slice(-9)))) {
        return { registered: true, name: p?.name }
      }
    }
  } catch {}
  return { registered: false }
}

// ─────────────────────────────────────────────
// Bridge WhatsApp → CRM (tabla `leads`)
//
// El bot ya avisaba por Telegram en cada mensaje de vendedor/comprador
// caliente, pero eso no dejaba rastro en el CRM — WhatsApp es el canal
// principal y no alimentaba el pipeline de leads del panel /admin.
// Aquí se extrae nombre + email + tipo (vendedor/comprador/inversor) de
// la conversación, cuando ya están, y se crea o actualiza el lead en
// `leads` (upsert por teléfono) para que quede en el mismo pipeline que
// los leads de la web.
// ─────────────────────────────────────────────
async function syncLeadFromWhatsApp(params: {
  phone: string
  latestMessage: string
  history: Array<{ message: string; direction: string }>
}): Promise<void> {
  if (!process.env.ANTHROPIC_API_KEY) return
  try {
    const transcript = [...params.history].reverse()
      .map(m => `${m.direction === 'inbound' ? 'Cliente' : 'Alejandro'}: ${m.message}`)
      .join('\n') + `\nCliente: ${params.latestMessage}`

    const extraction = await callAnthropic([
      {
        role: 'system',
        content: `Analiza esta conversación de WhatsApp de una inmobiliaria y devuelve SOLO un JSON con esta forma exacta, sin texto adicional ni markdown:
{"name": string|null, "email": string|null, "lead_type": "vendedor"|"comprador"|"inversor"|null}

- "vendedor": el cliente tiene una propiedad y quiere venderla, alquilarla o valorarla.
- "comprador": el cliente busca comprar o alquilar una propiedad.
- "inversor": el cliente pregunta por invertir capital, NPL o deuda bancaria.
- null si no hay señal clara de ninguna de las tres.
- "name" y "email" solo si el cliente los ha escrito explícitamente en la conversación. Nunca los inventes.`,
      },
      { role: 'user', content: transcript },
    ], 'claude-haiku-4-5-20251001', 150, 'json_object')

    // Claude a veces envuelve el JSON en fences de markdown (```json ... ```)
    // pese a la instruccion de no hacerlo. Se limpia antes de parsear.
    const cleaned = extraction.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
    let parsed: any
    try {
      parsed = JSON.parse(cleaned)
    } catch {
      const match = cleaned.match(/\{[\s\S]*\}/)
      parsed = match ? JSON.parse(match[0]) : null
    }
    const leadType = parsed?.lead_type
    if (!leadType) return

    const digits = params.phone.replace(/\D/g, '')
    const { data: existingRows } = await supabaseAdmin
      .from('leads').select('id, name, email')
      .ilike('phone', `%${digits.slice(-9)}%`)
      .limit(1)
    const existing = existingRows?.[0]

    if (existing) {
      const patch: Record<string, any> = { type: leadType, message: params.latestMessage }
      if (parsed.name && !existing.name) patch.name = parsed.name
      if (parsed.email && !existing.email) patch.email = parsed.email
      await supabaseAdmin.from('leads').update(patch).eq('id', existing.id)
    } else {
      await supabaseAdmin.from('leads').insert({
        name: parsed.name || null, email: parsed.email || null, phone: params.phone,
        type: leadType, source: 'whatsapp', message: params.latestMessage, status: 'new',
      })
    }
  } catch (e: any) {
    console.error('WA: lead sync failed:', e.message)
  }
}

async function handleInvestorSubscription(from: string): Promise<string> {
  const { registered, name } = await isRegisteredInvestor(from)

  // Alta / reactivación en la lista de avisos
  const row: any = { phone: from, is_active: true, source: registered ? 'registered' : 'whatsapp' }
  if (name) row.name = name
  try {
    await supabaseAdmin.from('investor_subscribers').upsert(row, { onConflict: 'phone' })
  } catch {}

  if (registered) {
    return `Perfecto${name ? ' ' + name : ''} ✅ Ya te tengo registrado como inversor y en la lista de avisos.\n\n`
      + `Te avisaré por aquí de cada nueva oportunidad en cuanto se publique.\n`
      + `También puedes consultarlas en tu panel privado 👉 ${INVESTOR_PORTAL}/dashboard`
  }
  return `¡Hecho! 🔔 Te apunto para avisarte por WhatsApp de cada nueva oportunidad de inversión.\n\n`
    + `Para acceder al panel privado con todos los detalles y documentación, regístrate aquí 👉 ${INVESTOR_PORTAL}/register\n\n`
    + `Cuando termines, escríbeme "ya estoy registrado" y te confirmo en la lista. 🤝`
}

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const mode = sp.get('hub.mode')
  const token = sp.get('hub.verify_token')
  const challenge = sp.get('hub.challenge')
  console.log('WA VERIFY:', { mode, token: token?.slice(0, 8) })
  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 })
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

// Meta firma cada aviso con la clave de la app (cabecera X-Hub-Signature-256).
// Sin esta comprobación cualquiera podía mandar mensajes falsos al bot
// (leads inventados, gasto de IA, avisos falsos por Telegram).
// Vía de escape temporal: WHATSAPP_SKIP_SIGNATURE=1 en Vercel.
async function validSignature(raw: string, header: string | null): Promise<boolean> {
  const secret = process.env.META_APP_SECRET
  if (process.env.WHATSAPP_SKIP_SIGNATURE === '1') return true
  if (!secret) {
    console.warn('WA: META_APP_SECRET no configurado — firma sin comprobar')
    return true
  }
  if (!header?.startsWith('sha256=')) return false
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw))
  const hex = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
  return safeEqual(hex, header.slice(7))
}

export async function POST(req: NextRequest) {
  let rawBody: any
  const rawText = await req.text().catch(() => '')
  if (!(await validSignature(rawText, req.headers.get('x-hub-signature-256')))) {
    console.error('WA: firma no válida — petición rechazada')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }
  try {
    rawBody = JSON.parse(rawText)
  } catch {
    return NextResponse.json({ ok: true })
  }

  console.log('WA WEBHOOK RECEIVED:', JSON.stringify(rawBody, null, 2))

  try {
    // ── Acuses de entrega (sent / delivered / read / failed) ──
    // Meta los empuja como "statuses" (no como "messages"). Actualizamos la
    // fila saliente que coincida por wa_message_id para ver si llegó y se leyó.
    const statuses = rawBody.entry?.[0]?.changes?.[0]?.value?.statuses
    if (Array.isArray(statuses) && statuses.length) {
      for (const s of statuses) {
        if (!s?.id || !s?.status) continue
        try {
          await supabaseAdmin
            .from('wa_conversations')
            .update({ status: s.status, status_at: new Date().toISOString() })
            .eq('wa_message_id', s.id)
        } catch {}
      }
      return NextResponse.json({ ok: true })
    }

    const msg = rawBody.entry?.[0]?.changes?.[0]?.value?.messages?.[0]

    // ── Agente del Equipo 360 pulsa "Escuchar bienvenida" en su plantilla ──
    if (msg?.type === 'button' && msg.button?.payload === PAYLOAD_AUDIO_BIENVENIDA) {
      const tel = String(msg.from || '')
      const { data: ag } = await supabaseAdmin.from('agentes').select('nombre').eq('telefono', tel).limit(1)
      const nombre = String(ag?.[0]?.nombre || '').split(/\s+/)[0]
      const ok = await enviarAudioNicol(tel, textoBienvenidaNicol(nombre || 'compañero'))
      if (!ok) console.log('WA: no se pudo enviar el audio de bienvenida de Nicol')
      return NextResponse.json({ ok: true })
    }

    // Texto, o el botón pulsado en una plantilla («Sí, llámame», «Mejor por aquí»…).
    const entrante = msg?.type === 'text' ? msg.text?.body
      : msg?.type === 'button' ? msg.button?.text
      : msg?.type === 'interactive' ? (msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title)
      : ''
    if (!msg || !entrante) {
      console.log('WA: skipping — no text message')
      return NextResponse.json({ ok: true })
    }

    const from = msg.from
    const text = String(entrante).trim()
    console.log('WA MESSAGE from', from, ':', text)

    // Anuncios "clic a WhatsApp" de Meta: el primer mensaje trae `referral`
    // con el anuncio de origen. Lo guardamos para medir qué campaña trae leads.
    const adRef = msg.referral && (msg.referral.source_id || msg.referral.headline) ? msg.referral : null

    // Meta reintenta el aviso si tardamos en contestar: si este mensaje ya
    // está guardado, no lo procesamos otra vez (evita respuestas dobles).
    if (msg.id) {
      const { count: dup } = await supabaseAdmin
        .from('wa_conversations')
        .select('id', { count: 'exact', head: true })
        .eq('wa_message_id', msg.id)
        .eq('direction', 'inbound')
      if ((dup || 0) > 0) {
        console.log('WA: duplicado ignorado', msg.id)
        return NextResponse.json({ ok: true })
      }
    }

    // Detectar si es primer contacto de este número
    const { count: prevCount } = await supabaseAdmin
      .from('wa_conversations')
      .select('*', { count: 'exact', head: true })
      .eq('phone', from)
    const isNewContact = (prevCount || 0) === 0

    // Guardar mensaje entrante — patrón correcto Supabase v2
    const { error: insertErr } = await supabaseAdmin.from('wa_conversations').insert({
      phone: from, message: text, direction: 'inbound', wa_message_id: msg.id,
    })
    if (insertErr) console.error('WA: save inbound failed:', insertErr.message)

    // ── AGENTE DEL EQUIPO 360 → Nicol en modo interno (nunca como cliente) ──
    // No crea leads, no lanza alertas de comprador/vendedor/inversor ni llamadas.
    const { data: agRows } = await supabaseAdmin.from('agentes').select('*')
      .eq('telefono', from.replace(/\D/g, '')).neq('estado', 'baja').limit(1)
    const agenteEquipo = agRows?.[0] as Agente | undefined
    if (agenteEquipo) {
      const [{ data: tareasAg }, { data: reunionesAg }, { data: histAg }] = await Promise.all([
        supabaseAdmin.from('agente_tareas').select('*').eq('agente_id', agenteEquipo.id).eq('estado', 'pendiente')
          .order('fecha_limite', { ascending: true, nullsFirst: false }).limit(8),
        supabaseAdmin.from('equipo_reuniones').select('*').gte('fecha', new Date().toISOString())
          .or(`agente_ids.is.null,agente_ids.cs.{${agenteEquipo.id}}`).order('fecha').limit(3),
        supabaseAdmin.from('wa_conversations').select('message, direction').eq('phone', from)
          .order('created_at', { ascending: false }).limit(8),
      ])
      const mensajesEquipo: Array<{ role: string; content: string }> = [{
        role: 'system',
        content: buildTeamPrompt({
          agente: agenteEquipo, tareas: (tareasAg || []) as Tarea[], reuniones: (reunionesAg || []) as Reunion[],
          enlacePortal: enlacePortal(agenteEquipo),
        }),
      }]
      ;(histAg || []).slice().reverse().forEach((m: any) =>
        mensajesEquipo.push({ role: m.direction === 'inbound' ? 'user' : 'assistant', content: m.message }))

      let replyEquipo = ''
      try {
        replyEquipo = toWhatsAppFormat(await callAnthropic(mensajesEquipo, 'claude-haiku-4-5-20251001', 320))
      } catch (e: any) {
        console.error('WA equipo: Anthropic error:', e?.message)
      }
      if (!replyEquipo.trim()) {
        replyEquipo = `Hola ${agenteEquipo.nombre.split(/\s+/)[0]}, te leo. Se lo paso a José Luis y te responde por aquí. Tu portal: ${enlacePortal(agenteEquipo)}`
      }
      const envio = await sendWA(from, replyEquipo)
      await supabaseAdmin.from('wa_conversations').insert({ phone: from, message: replyEquipo, direction: 'outbound' })
      if (envio.ok && audioClientesActivo()) {
        if (textoHablado(replyEquipo).length >= 20) {
          await enviarAudioNicol(from, await guionHablado(replyEquipo, 'equipo')).catch(() => false)
        }
      }
      await sendTelegramNotification(`👥 <b>Equipo · ${agenteEquipo.nombre}</b> escribió al 611:\n💬 "${text.slice(0, 200)}"`).catch(() => {})
      return NextResponse.json({ ok: true })
    }

    // ¿Responde a un WhatsApp de campaña? (base de datos de publicidad)
    const campResp = await respuestaWhatsAppCampana(from, text).catch((e: any) => { console.error('WA campaña:', e?.message); return null })
    if (campResp?.accion === 'mas_tarde' || campResp?.accion === 'no_interesa') {
      const respuesta = campResp.accion === 'mas_tarde'
        ? 'Perfecto 🙂 Te llamo un poco más tarde. Si te va mejor a una hora concreta, dímela y la apunto.'
        : 'Entendido, gracias por decírnoslo 🙏 Si en algún momento necesitas algo de vivienda, aquí estamos.'
      await sendWA(from, respuesta)
      await supabaseAdmin.from('wa_conversations').insert({ phone: from, message: respuesta, direction: 'outbound' })
      return NextResponse.json({ ok: true })
    }

    // Quiere trabajar con nosotros: no es un cliente (sin alertas de comprador/vendedor)
    const quiereUnirse = QUIERE_UNIRSE.test(text)
    if (quiereUnirse) {
      await sendTelegramNotification(`🤝 <b>Quiere unirse al equipo</b> (no es cliente)\n📱 ${from}\n💬 "${text.slice(0, 200)}"`).catch(() => {})
    }

    // Lead que llega desde un anuncio de Meta → al CRM con su campaña
    if (adRef && isNewContact && !quiereUnirse) {
      const adLabel = [adRef.headline, adRef.source_id && `anuncio ${adRef.source_id}`].filter(Boolean).join(' · ')
      try {
        const digits = from.replace(/\D/g, '')
        const { data: prev } = await supabaseAdmin.from('leads').select('id')
          .ilike('phone', `%${digits.slice(-9)}%`).limit(1)
        if (!prev?.length) {
          await supabaseAdmin.from('leads').insert({
            phone: from, source: 'anuncio_meta_whatsapp', status: 'new',
            message: `[Anuncio: ${adLabel || adRef.source_url || 'Meta'}] ${text}`.slice(0, 2000),
          })
        }
      } catch (e: any) { console.error('WA: lead de anuncio no guardado:', e?.message) }
      await sendTelegramNotification(
        `📣 <b>Lead desde ANUNCIO de Meta</b>\n\n📱 ${from}\n🎯 ${adLabel || adRef.source_url || 'sin datos del anuncio'}\n💬 "${text.slice(0, 200)}"`
      ).catch(() => {})
    }

    // Notificación especial para contacto nuevo
    if (isNewContact && !quiereUnirse) {
      await sendTelegramNotification(
        `🆕 <b>NUEVO CONTACTO WhatsApp</b>\n\n📱 ${from}\n💬 "${text.slice(0, 200)}"\n\n🔗 Ver: https://www.group360iniciativas.com/admin/mensajes`
      )
    }

    // ── Suscripción de inversor a avisos de oportunidades ──
    const t = text.toLowerCase()
    const mentionsNotify = /av[ií]s|notific/.test(t)
    const mentionsInvestOpp = /inversor|oportunidad|invertir/.test(t)
    const registeredBack = /ya (estoy|me he) registrad|ya me registr/.test(t)
    const wantsInvestorNotify = registeredBack || (mentionsNotify && mentionsInvestOpp)

    if (wantsInvestorNotify) {
      const subReply = await handleInvestorSubscription(from)
      await sendWA(from, subReply)
      try {
        await supabaseAdmin.from('wa_conversations').insert({
          phone: from, message: subReply, direction: 'outbound',
        })
      } catch {}
      await sendTelegramNotification(
        `💼 <b>Inversor en lista de avisos</b>\n\n📱 ${from}\n💬 "${text.slice(0, 160)}"`
      )
      return NextResponse.json({ ok: true })
    }

    // Historial
    const { data: history, error: histErr } = await supabaseAdmin
      .from('wa_conversations')
      .select('message, direction')
      .eq('phone', from)
      .order('created_at', { ascending: false })
      .limit(8)
    if (histErr) console.error('WA: history fetch failed:', histErr.message)

    // Propiedades relevantes al mensaje.
    // Con 200+ propiedades del feed de eXp, un simple `.limit(20)` sin
    // orden devuelve una muestra casi aleatoria — si el cliente pregunta
    // por una referencia o zona concreta, lo normal es que no esté entre
    // esas 20 y el bot "no responda" sobre esa propiedad. Primero se busca
    // por referencia exacta, luego por zona mencionada, y solo si no hay
    // pista se cae al muestreo general (propio primero, luego eXp).
    const refMatch = text.match(/EXP\s?-?\s?\d{3,7}/i)
    const refCode = refMatch ? refMatch[0].replace(/[\s-]/g, '').toUpperCase() : null
    const zoneKeywords = [...config.zonasCostaDorada, "Vilaseca", "L'Ampolla", 'Priorat', 'Cap Salou']
    const mentionedZone = zoneKeywords.find(z => t.includes(z.toLowerCase()))

    // Mensajes que llegan desde la web: "me interesa la propiedad: <título>\n
    // https://…/propiedades/<uuid>". Se busca primero por id del enlace y, si
    // el mensaje no trae enlace (versiones antiguas del botón), por título.
    // Se mira también el historial entrante para que las preguntas siguientes
    // ("¿tiene garaje?") sigan teniendo esa propiedad en contexto.
    // Si el mensaje actual ya menciona otra referencia o zona, manda el mensaje actual.
    const inboundText = (refCode || mentionedZone) ? text : [text, ...(history || []).filter((m: any) => m.direction === 'inbound').map((m: any) => m.message)].join('\n')
    const linkedId = inboundText.match(/propiedades\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)?.[1]
    const titleMatch = inboundText.match(/interesa la propiedad:\s*([^\n(]+)/i)?.[1]?.trim()

    let properties: any[] = []
    let propsErr: any = null

    if (linkedId) {
      const { data, error } = await supabaseAdmin
        .from('properties').select('*').eq('id', linkedId).limit(1)
      properties = data || []
      propsErr = error
    }

    if (!properties.length && titleMatch && titleMatch.length >= 6) {
      const { data, error } = await supabaseAdmin
        .from('properties').select('*').eq('is_active', true)
        .ilike('title', `%${titleMatch.replace(/[%_,()]/g, ' ').slice(0, 120)}%`).limit(3)
      properties = data || []
      propsErr = propsErr || error
    }

    if (!properties.length && refCode) {
      const { data, error } = await supabaseAdmin
        .from('properties').select('*').eq('is_active', true)
        .ilike('external_ref', `%${refCode}%`).limit(5)
      properties = data || []
      propsErr = error
    }

    if (!properties.length && mentionedZone) {
      const { data, error } = await supabaseAdmin
        .from('properties').select('*').eq('is_active', true)
        .or(`location.ilike.%${mentionedZone}%,city.ilike.%${mentionedZone}%,zone.ilike.%${mentionedZone}%`)
        .limit(20)
      properties = data || []
      propsErr = propsErr || error
    }

    if (!properties.length) {
      const [{ data: own, error: ownErr }, { data: expSample, error: expErr }] = await Promise.all([
        supabaseAdmin.from('properties').select('*').eq('is_active', true)
          .in('channel', ['personal', 'bancaria', 'alquiler']).limit(10),
        supabaseAdmin.from('properties').select('*').eq('is_active', true)
          .eq('channel', 'exp').limit(10),
      ])
      properties = [...(own || []), ...(expSample || [])]
      propsErr = ownErr || expErr
    }

    if (propsErr) console.error('WA: properties fetch failed:', propsErr.message)

    // Disponibilidad agente
    const { data: availability } = await supabaseAdmin
      .from('agent_availability')
      .select('date_from, date_to, notes, status')
      .gte('date_from', new Date().toISOString())
      .order('date_from')
      .limit(5)

    const propsContext = properties?.length
      ? properties.map((p: any) => {
          const isAlquiler = p.channel === 'alquiler' || p.channel === 'alquiler_turistico'

          let precioInfo = ''
          if (isAlquiler) {
            const lineasPrecio: string[] = []
            if (p.price_per_night) lineasPrecio.push(`Base: €${p.price_per_night}/noche`)
            if (p.price_high_season) lineasPrecio.push(`Temporada alta: €${p.price_high_season}/noche`)
            if (p.price_mid_season) lineasPrecio.push(`Temporada media: €${p.price_mid_season}/noche`)
            if (p.price_low_season) lineasPrecio.push(`Temporada baja: €${p.price_low_season}/noche`)
            if (p.min_nights) lineasPrecio.push(`Mínimo ${p.min_nights} noches`)
            precioInfo = lineasPrecio.length > 0 ? lineasPrecio.join(' | ') : 'Precio a consultar'
          } else {
            precioInfo = Number(p.price) > 0
              ? `${Number(p.price).toLocaleString('es-ES')}€`
              : 'Precio a consultar'
          }

          const caracteristicas = [
            p.bedrooms && `${p.bedrooms} dormitorios`,
            p.bathrooms && `${p.bathrooms} baños`,
            (p.area_sqm || p.area_m2) && `${p.area_sqm || p.area_m2}m² construidos`,
            p.plot_m2 && `parcela ${p.plot_m2}m²`,
          ].filter(Boolean).join(' | ')

          const desc = p.description || ''
          const amenidades: string[] = []
          if (desc.toLowerCase().includes('piscina')) amenidades.push('piscina privada')
          if (desc.toLowerCase().includes('jacuzzi')) amenidades.push('jacuzzi')
          if (desc.toLowerCase().includes('terraza')) amenidades.push('terraza')
          if (desc.toLowerCase().includes('barbacoa')) amenidades.push('barbacoa')
          if (desc.toLowerCase().includes('garaje')) amenidades.push('garaje')
          if (desc.toLowerCase().includes('jardín') || desc.toLowerCase().includes('jardin')) amenidades.push('jardín')
          if (desc.toLowerCase().includes('aire acondicionado')) amenidades.push('aire acondicionado')
          if (desc.toLowerCase().includes('calefacción') || desc.toLowerCase().includes('calefaccion')) amenidades.push('calefacción')
          if (desc.toLowerCase().includes('suite')) amenidades.push('suite principal')
          if (desc.toLowerCase().includes('solarium') || desc.toLowerCase().includes('solárium')) amenidades.push('solárium')

          return `PROPIEDAD: ${p.title}
Tipo: ${isAlquiler ? 'alquiler_turistico' : (p.type || p.channel || 'venta')} | Estado: ${p.status || p.property_status || 'disponible'}
Ubicación: ${p.location}
Ficha: https://www.group360iniciativas.com/propiedades/${p.id}
Precio: ${precioInfo}
Características: ${caracteristicas || 'ver descripción'}
Extras: ${amenidades.length > 0 ? amenidades.join(', ') : 'ver descripción'}
Descripción completa: ${p.description || 'Sin descripción'}
ROI estimado: ${p.estimated_roi || p.roi_percentage ? (p.estimated_roi || p.roi_percentage) + '%' : 'consultar'}`
        }).join('\n\n---\n\n')
      : 'Sin propiedades disponibles actualmente.'

    const availContext = availability?.length
      ? availability.map((a: any) =>
          `• ${new Date(a.date_from).toLocaleString('es-ES')} — ${a.notes || a.status}`
        ).join('\n')
      : 'Sin visitas agendadas próximamente.'

    const style = styleFor(from)
    console.log('WA STYLE', style.id, style.nombre)
    const fullSystemPrompt = buildSystemPrompt({
      propsContext, availContext, style, isNewContact, adRef,
    })

    const conversationMessages: Array<{ role: string; content: string }> = [
      { role: 'system', content: fullSystemPrompt },
    ]
    if (history) {
      history.slice().reverse().forEach((m: any) => {
        conversationMessages.push({
          role: m.direction === 'inbound' ? 'user' : 'assistant',
          content: m.message,
        })
      })
    }

    // El cliente pide por WhatsApp que le llamen → Nicol (voz) le llama ya, sabiendo de qué se ha hablado.
    if (process.env.ELEVENLABS_AGENT_ID && pideLlamada(text) && !rateLimited(`voz-wa:${from}`, 2, 60 * 60 * 1000)) {
      const digitosWa = from.replace(/\D/g, '')
      // Antes de llamar, se extrae de la conversación el nombre que haya escrito (y se guarda en el lead),
      // para que Nicol le salude por su nombre. Si no lo dijo, Nicol se lo pregunta al empezar.
      await syncLeadFromWhatsApp({ phone: from, latestMessage: text, history: history || [] })
      const { data: leadRow } = await supabaseAdmin.from('leads').select('name')
        .ilike('phone', `%${digitosWa.slice(-9)}%`).order('created_at', { ascending: false }).limit(1)
      const nombre = (leadRow?.[0]?.name || '').trim().split(' ')[0]
      const piso = properties[0]
      let aviso = '¡Claro! Te llamo ahora mismo 📞 Ten el móvil a mano.'
      // Si viene de una campaña: agente y número de campaña, y el resultado vuelve a esa campaña.
      const camp = campResp?.contacto ? opcionesLlamadaCampana(campResp.contacto) : null
      try {
        const r = await lanzarLlamada(`+${digitosWa}`, {
          ...(camp?.variables || {}),
          nombre: nombre || (campResp?.contacto?.name || '').trim().split(' ')[0],  // vacío si no lo sabemos: Nicol se lo pregunta
          saludo: nombre ? `Hola ${nombre}` : 'Hola',
          motivo: 'me has pedido por WhatsApp que te llame',
          telefono: `+${digitosWa}`,
          propiedad: piso?.title || 'ninguna en concreto',
          propiedad_id: piso?.id ? String(piso.id) : '',
          propiedad_ficha: piso ? fichaHablada(piso) : 'Sin piso concreto: pregúntale qué busca.',
          resumen_chat: resumenChat(history || [], text),
        }, camp?.opts)
        if (campResp?.contacto) await marcarLlamadaCampana(campResp.contacto.id, r.conversation_id)
        sendTelegramNotification(`📞 <b>Nicol está llamando</b> a +${digitosWa} (lo pidió por WhatsApp)`).catch(() => {})
      } catch (e: any) {
        console.error('WA voz:', e.message)
        aviso = 'Ahora mismo no puedo llamarte, pero José Luis te llama en unos minutos 🙏'
        sendTelegramNotification(`⚠️ <b>Pidió llamada por WhatsApp y no se pudo lanzar</b>: +${digitosWa}. Llámale tú.
${e.message}`).catch(() => {})
      }
      await sendWA(from, aviso)
      await supabaseAdmin.from('wa_conversations').insert({ phone: from, message: aviso, direction: 'outbound' })
      return NextResponse.json({ ok: true })
    }

    // Respuesta IA
    let reply: string
    if (!process.env.ANTHROPIC_API_KEY) {
      console.warn('WA: ANTHROPIC_API_KEY not set — using fallback')
      reply = `Hola! Soy el asistente de GROUP 360 INICIATIVAS. 🏠\n\nUn especialista te contactará pronto.\n\nMás info: https://group360iniciativas.com`
    } else {
      try {
        reply = toWhatsAppFormat(await callAnthropic(conversationMessages, 'claude-haiku-4-5-20251001', 320))
        console.log('WA AI reply:', reply.slice(0, 100))
      } catch (e: any) {
        console.error('WA: Anthropic error:', e.message)
        reply = `Gracias por escribirnos. 🏠\n\nUn especialista de GROUP 360 te contactará pronto.\n\nVisítanos: https://group360iniciativas.com`
      }
    }

    // Nunca mandar un mensaje vacío (la IA a veces devuelve solo espacios o nada).
    if (!reply || !reply.trim()) {
      console.warn('WA: respuesta vacía de la IA — uso respuesta de reserva')
      const quiereLlamada = /llam/i.test(text)
      if (quiereLlamada) sendTelegramNotification(`📞 <b>Pidió que le llamen por WhatsApp</b>: +${from.replace(/\D/g, '')}. Llámale tú.`).catch(() => {})
      reply = quiereLlamada
        ? 'Perfecto, te llamamos en unos minutos 📞 Ten el móvil a mano.'
        : 'Perdona, no te he entendido bien. ¿Me lo puedes repetir? 🙏'
    }

    // Enviar respuesta por WhatsApp
    const sendResult = await sendWA(from, reply)
    console.log('WA SEND result:', sendResult)

    // Nota de voz de Nicol con la misma respuesta (el texto se queda por los enlaces)
    if (sendResult.ok && audioClientesActivo()) {
      if (textoHablado(reply).length >= 20) {
        const okAudio = await enviarAudioNicol(from, await guionHablado(reply, 'cliente')).catch(() => false)
        if (!okAudio) console.log('WA: no se pudo enviar la nota de voz de Nicol')
      }
    }

    // Guardar respuesta saliente
    const { error: outErr } = await supabaseAdmin.from('wa_conversations').insert({
      phone: from, message: reply, direction: 'outbound',
    })
    if (outErr) console.error('WA: save outbound failed:', outErr.message)

    // Detectar vendedor — máxima prioridad
    const sellerKeywords = ['quiero vender', 'tengo una casa', 'tengo un piso', 'tengo una propiedad', 'mi propiedad', 'cuánto vale', 'valoración', 'tasación', 'vender mi']
    const isSeller = !quiereUnirse && sellerKeywords.some(k => text.toLowerCase().includes(k))
    if (isSeller) {
      await sendTelegramNotification(
        `🏠 <b>VENDEDOR DETECTADO — URGENTE</b>\n\n📱 ${from}\n💬 "${text.slice(0, 200)}"\n\n⚡ <b>Contactar AHORA para captación</b>`
      )
    }

    // Detectar comprador / inversor caliente
    const hotKeywords = ['compro', 'comprar', 'presupuesto', 'inversión', 'invertir', 'visita', 'me interesa', 'cuánto cuesta', 'precio', 'reserva', 'escritura', 'notaría', 'alquiler turístico', 'rentabilidad', 'npl', 'hipoteca', 'impagada', 'deuda bancaria', 'deudor', 'capital disponible', 'quiero invertir', 'josé luis', 'llamada']
    const isHot = !isSeller && !quiereUnirse && hotKeywords.some(k => text.toLowerCase().includes(k))
    if (isHot) {
      await sendTelegramNotification(
        `🔥 <b>WhatsApp — lead caliente</b>\n\n📱 ${from}\n💬 "${text.slice(0, 200)}"`
      )
    }

    // Solo se llama a OpenAI una segunda vez (extracción) cuando ya hay
    // señal de vendedor/comprador/inversor — evita gastar en cada mensaje.
    if (isSeller || isHot) {
      await syncLeadFromWhatsApp({ phone: from, latestMessage: text, history: history || [] })
    }

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('WA POST unhandled error:', e.message, e.stack)
    return NextResponse.json({ ok: true })
  }
}
