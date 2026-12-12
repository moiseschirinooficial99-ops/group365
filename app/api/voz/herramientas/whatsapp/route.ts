import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { normalizePhone, sendTelegramNotification, sendWhatsAppMessage, sendWhatsAppTemplate } from '@/lib/notifications'
import { enlaceFicha, noAutorizado, vozAutorizada } from '@/lib/voz'

// Herramienta "enviar_whatsapp" del agente de voz (Nicol): durante la llamada manda por WhatsApp,
// desde el 611 251 818, el enlace que el cliente necesita:
//   que = "inversores"  → registro en el área de inversores
//   que = "pisos"       → fichas de los pisos (propiedad_ids) o el buscador de compra
//   que = "alquiler"    → buscador de alquiler
//   que = "valoracion"  → página para pedir la valoración de su vivienda
// Si el cliente escribió en las últimas 24 h va como texto libre; si no, por la plantilla
// de seguimiento (Meta solo deja escribir primero con plantilla).

const SITE = 'https://www.group360iniciativas.com'

const ENLACES: Record<string, { texto: string; url: string }> = {
  inversores: { texto: 'Aquí puedes registrarte en el área de inversores de GROUP 360 y ver las oportunidades', url: `${SITE}/inversores/register` },
  pisos: { texto: 'Aquí tienes las viviendas en venta', url: `${SITE}/compras` },
  alquiler: { texto: 'Aquí tienes las viviendas en alquiler', url: `${SITE}/alquileres` },
  valoracion: { texto: "Aquí puedes dejarnos los datos de tu vivienda y José Luis te prepara la valoración gratuita", url: `${SITE}/#contacto` },
}

export async function POST(req: NextRequest) {
  if (!vozAutorizada(req)) return noAutorizado()
  const b = await req.json().catch(() => ({})) as Record<string, any>

  const tel = normalizePhone(String(b.telefono || ''))
  const que = String(b.que || '').toLowerCase()
  const base = ENLACES[que]
  if (!tel || !base) {
    return NextResponse.json({ resultado: 'Falta el teléfono o el tipo de enlace (inversores, pisos, alquiler o valoracion). No digas que lo has enviado.' })
  }

  const ids = String(b.propiedad_ids || '').split(/[,\s]+/).filter(Boolean).slice(0, 3)
  const enlaces = que === 'pisos' && ids.length ? ids.map(enlaceFicha) : [base.url]
  const texto = que === 'pisos' && ids.length
    ? `Aquí tienes ${ids.length > 1 ? 'los pisos' : 'el piso'} que hemos comentado: ${enlaces.join(' · ')}`
    : `${base.texto}: ${enlaces[0]}`
  const nombre = String(b.nombre || '').trim().split(/\s+/)[0] || '👋'

  try {
    // ¿Ventana de 24 h abierta? (el cliente nos escribió hace menos de 24 h)
    const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    const { count } = await supabaseAdmin.from('wa_conversations').select('id', { count: 'exact', head: true })
      .eq('phone', tel).eq('direction', 'inbound').gte('created_at', desde)

    let ok = true
    if ((count || 0) > 0) {
      await sendWhatsAppMessage(tel, `Hola ${nombre}, soy Nicol de GROUP 360. ${texto}`)
    } else {
      ok = await sendWhatsAppTemplate(tel, process.env.WHATSAPP_TEMPLATE_TRAS_LLAMADA || 'g360_nicol_tras_llamada', 'es', [nombre, texto])
    }
    if (!ok) {
      return NextResponse.json({ resultado: 'No se ha podido enviar el WhatsApp ahora. Dile que José Luis se lo manda en un rato por WhatsApp.' })
    }
    sendTelegramNotification(`💬 <b>Nicol envió por WhatsApp</b> (${que}) a +${tel}`).catch(() => {})
    return NextResponse.json({ resultado: 'Enviado. Dile que ya le ha llegado un WhatsApp desde este mismo número, que lo guarde.' })
  } catch (e: any) {
    console.error('VOZ whatsapp:', e.message)
    return NextResponse.json({ resultado: 'No se ha podido enviar el WhatsApp ahora. Dile que José Luis se lo manda en un rato por WhatsApp.' })
  }
}
