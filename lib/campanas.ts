import { supabaseAdmin } from '@/lib/supabase'
import { sendTelegramNotification, sendWhatsAppTemplate } from '@/lib/notifications'
import { fmtFecha } from '@/lib/citas'
import { lanzarLlamada, telefonoE164 } from '@/lib/voz'

// Campañas de llamadas: Alejandra llama a una base de datos importada desde el panel,
// capta, agenda visitas con José Luis y deja cada resultado en el CRM.
//
// Variables de entorno (Vercel → 360group):
//   ELEVENLABS_CAMPANA_AGENT_ID   agente de captación (si falta, usa ELEVENLABS_AGENT_ID)
//   ELEVENLABS_CAMPANA_PHONE_ID   número 611 251 818 importado en ElevenLabs (si falta, usa ELEVENLABS_PHONE_ID)
//   CAMPANA_SIMULTANEAS           llamadas a la vez (por defecto 3; el plan de ElevenLabs marca el máximo)
//   WHATSAPP_TEMPLATE_TRAS_LLAMADA  plantilla aprobada en Meta, 2 variables (nombre, siguiente paso). Por defecto g360_tras_llamada
//   WHATSAPP_TEMPLATE_LLAMADA_PERDIDA plantilla aprobada en Meta, 1 variable (nombre). Por defecto g360_llamada_perdida
// Los WhatsApp salen del número de la API (611 251 818), el mismo que ve el cliente en la llamada.

export const GOALS = {
  publicidad: { label: 'Leads de publicidad', leadType: 'contacto', motivo: 'hace poco dejaste tus datos en un anuncio nuestro pidiendo información sobre viviendas, y quería ver en qué te puedo ayudar' },
  captacion: { label: 'Captación de vendedores', leadType: 'vendedor', motivo: 'estamos ayudando a propietarios de tu zona a vender su vivienda y quería saber si te lo estás planteando' },
  comprador: { label: 'Compradores', leadType: 'comprador', motivo: 'en su día nos pediste información para comprar vivienda y tenemos opciones nuevas en tu zona' },
  reactivacion: { label: 'Reactivar antiguos contactos', leadType: 'contacto', motivo: 'hace un tiempo hablaste con nosotros y quería saber si sigues buscando o pensando en vender' },
  inversor: { label: 'Inversores', leadType: 'inversor', motivo: 'tenemos oportunidades de inversión con buena rentabilidad en la Costa Dorada' },
} as const
export type Goal = keyof typeof GOALS

export const CONTACT_STATUS: Record<string, string> = {
  pendiente: 'Pendiente', llamando: 'Llamando…', no_contesta: 'No contesta', volver_a_llamar: 'Volver a llamar',
  interesado: 'Interesado', cita: 'Cita agendada', cerrado: 'Cerrado', no_interesa: 'No le interesa',
  no_llamar: 'No llamar', error: 'Error',
}

// ── Horario de llamadas comerciales: lunes a viernes, 10–14 y 16–20:30 (hora de Madrid) ──
const VENTANAS: Array<[number, number]> = [[10 * 60, 14 * 60], [16 * 60, 20 * 60 + 30]]

function ahoraMadrid(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).map(x => [x.type, x.value]))
  const dia = String(p.weekday).toLowerCase()
  return { finde: dia.startsWith('sáb') || dia.startsWith('dom'), minutos: Number(p.hour) * 60 + Number(p.minute) }
}

export function enHorarioDeLlamadas(d = new Date()) {
  const { finde, minutos } = ahoraMadrid(d)
  return !finde && VENTANAS.some(([a, b]) => minutos >= a && minutos < b)
}

export const HORARIO_TEXTO = 'lunes a viernes de 10:00 a 14:00 y de 16:00 a 20:30'

function saludo(d = new Date()) {
  const { minutos } = ahoraMadrid(d)
  return minutos < 14 * 60 + 30 ? 'Buenos días' : 'Buenas tardes'
}

const horas = (n: number) => new Date(Date.now() + n * 3600_000).toISOString()

// ── Importar contactos ──────────────────────────────────────────────────
export type ContactoImport = { name?: string; phone: string; zone?: string; notes?: string }

export async function importarContactos(campaignId: string, filas: ContactoImport[]) {
  const vistos = new Set<string>()
  const validos: any[] = []
  let invalidos = 0
  for (const f of filas) {
    const phone = telefonoE164(String(f.phone || ''))
    if (!phone || vistos.has(phone)) { invalidos++; continue }
    vistos.add(phone)
    validos.push({
      campaign_id: campaignId, phone,
      name: (f.name || '').trim().slice(0, 80) || null,
      zone: (f.zone || '').trim().slice(0, 80) || null,
      notes: (f.notes || '').trim().slice(0, 500) || null,
    })
  }
  // Quien pidió no ser llamado no entra.
  const { data: bloqueados } = await supabaseAdmin.from('do_not_call').select('phone').in('phone', validos.map(v => v.phone))
  const fuera = new Set((bloqueados || []).map((b: any) => b.phone))
  const filasOk = validos.filter(v => !fuera.has(v.phone))
  for (let i = 0; i < filasOk.length; i += 500) {
    const { error } = await supabaseAdmin.from('call_contacts')
      .upsert(filasOk.slice(i, i + 500), { onConflict: 'campaign_id,phone', ignoreDuplicates: true })
    if (error) throw error
  }
  return { importados: filasOk.length, invalidos, bloqueados: fuera.size }
}

// ── Lanzar la siguiente tanda ──────────────────────────────────────────
export async function lanzarTanda(campaignId: string, cuantos = 3) {
  if (!enHorarioDeLlamadas()) return { lanzadas: 0, motivo: `Fuera de horario (${HORARIO_TEXTO}).` }

  const { data: camp } = await supabaseAdmin.from('call_campaigns').select('*').eq('id', campaignId).single()
  if (!camp) return { lanzadas: 0, motivo: 'Campaña no encontrada.' }
  if (camp.status !== 'activa') return { lanzadas: 0, motivo: 'La campaña está pausada.' }

  // Llamadas que se quedaron colgadas en "llamando" (sin webhook en 15 min): cuentan como no contesta.
  const hace15 = new Date(Date.now() - 15 * 60_000).toISOString()
  await supabaseAdmin.from('call_contacts').update({ status: 'no_contesta', next_call_at: horas(3) })
    .eq('status', 'llamando').lt('last_call_at', hace15)

  const max = Math.max(1, Number(process.env.CAMPANA_SIMULTANEAS) || 3)
  const { count: enCurso } = await supabaseAdmin.from('call_contacts')
    .select('id', { count: 'exact', head: true }).eq('status', 'llamando')
  const huecos = Math.min(cuantos, max - (enCurso || 0))
  if (huecos <= 0) return { lanzadas: 0, motivo: `Ya hay ${enCurso} llamadas en curso (máximo ${max}).` }

  const ahora = new Date().toISOString()
  const { data: cola } = await supabaseAdmin.from('call_contacts').select('*')
    .eq('campaign_id', campaignId)
    .in('status', ['pendiente', 'no_contesta', 'volver_a_llamar'])
    .lt('attempts', camp.max_attempts || 3)
    .or(`next_call_at.is.null,next_call_at.lte.${ahora}`)
    .order('attempts', { ascending: true }).order('created_at', { ascending: true })
    .limit(huecos * 3)
  if (!cola?.length) return { lanzadas: 0, motivo: 'No quedan contactos por llamar ahora.' }

  const { data: bloqueados } = await supabaseAdmin.from('do_not_call').select('phone').in('phone', cola.map((c: any) => c.phone))
  const fuera = new Set((bloqueados || []).map((b: any) => b.phone))
  const goal = GOALS[(camp.goal as Goal) || 'publicidad'] || GOALS.publicidad

  let lanzadas = 0
  const errores: string[] = []
  for (const c of cola) {
    if (lanzadas >= huecos) break
    if (fuera.has(c.phone)) {
      await supabaseAdmin.from('call_contacts').update({ status: 'no_llamar' }).eq('id', c.id)
      continue
    }
    // Reservar el contacto antes de llamar para que otra tanda no lo coja.
    const { data: reservado } = await supabaseAdmin.from('call_contacts')
      .update({ status: 'llamando', attempts: c.attempts + 1, last_call_at: new Date().toISOString() })
      .eq('id', c.id).eq('status', c.status).select('id').maybeSingle()
    if (!reservado) continue
    try {
      const r = await lanzarLlamada(c.phone, {
        nombre: c.name || '',
        saludo: saludo(),
        motivo: camp.motive || goal.motivo,
        objetivo: camp.goal,
        zona: c.zone || '',
        notas: c.notes || '',
        telefono: c.phone,
        contacto_id: c.id,
        propiedad_ficha: '',
        propiedad_id: '',
      }, {
        agentId: process.env.ELEVENLABS_CAMPANA_AGENT_ID,
        phoneId: process.env.ELEVENLABS_CAMPANA_PHONE_ID,
      })
      await supabaseAdmin.from('call_contacts').update({ conversation_id: r.conversation_id || null }).eq('id', c.id)
      lanzadas++
    } catch (e: any) {
      errores.push(e.message)
      await supabaseAdmin.from('call_contacts')
        .update({ status: 'error', result_summary: String(e.message).slice(0, 300) }).eq('id', c.id)
      // Si falla la configuración (claves, número), no seguir quemando contactos.
      if (/Faltan|401|403|404/.test(e.message)) break
    }
  }
  return { lanzadas, motivo: errores.length ? `Errores: ${errores[0]}` : null }
}

// ── Resultado de una llamada (lo llama el webhook /api/voz/fin) ─────────
const ORDEN_LEAD = ['new', 'contacted', 'qualified', 'converted']

export async function buscarContactoDeLlamada(conversationId?: string, contactoId?: string) {
  if (contactoId) {
    const { data } = await supabaseAdmin.from('call_contacts').select('*, call_campaigns(*)').eq('id', contactoId).maybeSingle()
    if (data) return data
  }
  if (conversationId) {
    const { data } = await supabaseAdmin.from('call_contacts').select('*, call_campaigns(*)').eq('conversation_id', conversationId).maybeSingle()
    if (data) return data
  }
  return null
}

export async function llamadaNoContestada(contacto: any, motivo = 'no contesta') {
  // La primera vez que no contesta: WhatsApp desde el mismo número para que sepa quién llamaba.
  let waMissed: string | null = null
  if (!contacto.wa_missed_sent_at && !contacto.wa_followup_sent_at) {
    const ok = await sendWhatsAppTemplate(contacto.phone,
      process.env.WHATSAPP_TEMPLATE_LLAMADA_PERDIDA || 'g360_llamada_perdida', 'es', [primerNombre(contacto.name)])
    if (ok) waMissed = new Date().toISOString()
    else console.error('Campaña: no salió el WhatsApp de llamada perdida (¿plantilla sin aprobar?)', contacto.phone)
  }
  await supabaseAdmin.from('call_contacts').update({
    status: 'no_contesta',
    next_call_at: horas(contacto.attempts >= 2 ? 24 : 3),
    result_summary: motivo,
    ...(waMissed ? { wa_missed_sent_at: waMissed } : {}),
  }).eq('id', contacto.id)
}

const primerNombre = (n?: string | null) => (n || '').trim().split(/\s+/)[0] || 'hola'

// Tras hablar: WhatsApp desde el 611 251 818 con el siguiente paso, para que el cliente
// guarde el número de GROUP 360 y el seguimiento siga por ahí (el bot ve este mensaje como contexto).
async function seguimientoWhatsApp(contacto: any, status: string, nombre: string | null) {
  if (contacto.wa_followup_sent_at || !['cita', 'cerrado', 'interesado', 'volver_a_llamar'].includes(status)) return null
  let paso = 'Te escribo por aquí con las opciones que hemos hablado.'
  if (status === 'cita' || status === 'cerrado') {
    const digitos = contacto.phone.replace(/\D/g, '').slice(-9)
    const { data: cita } = await supabaseAdmin.from('appointments').select('starts_at, kind')
      .ilike('phone', `%${digitos}%`).gte('starts_at', new Date().toISOString()).neq('status', 'cancelada')
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    paso = cita
      ? `Tu ${cita.kind === 'visita' ? 'visita' : 'cita'} con José Luis queda para el ${fmtFecha(cita.starts_at)}. Si necesitas cambiarla, dínoslo por aquí.`
      : 'José Luis te escribe por aquí para cerrar el día y la hora.'
  } else if (status === 'volver_a_llamar') {
    paso = 'Te vuelvo a llamar cuando me dijiste; si te va mejor por aquí, escríbeme.'
  }
  const ok = await sendWhatsAppTemplate(contacto.phone,
    process.env.WHATSAPP_TEMPLATE_TRAS_LLAMADA || 'g360_tras_llamada', 'es', [primerNombre(nombre || contacto.name), paso])
  if (!ok) console.error('Campaña: no salió el WhatsApp de seguimiento (¿plantilla sin aprobar?)', contacto.phone)
  return ok ? new Date().toISOString() : null
}

type Resultado = {
  resultado: string | null; tipo: string | null; temperatura: string | null; zona: string | null
  presupuesto: string | null; fecha_rellamada: string | null; resumen: string; segundos: number; nombre: string | null
}

export async function aplicarResultado(contacto: any, r: Resultado) {
  const camp = contacto.call_campaigns || {}
  const resultado = (r.resultado || '').toLowerCase().replace(/\s+/g, '_')
  const estados = ['interesado', 'cita', 'cerrado', 'no_interesa', 'no_llamar', 'volver_a_llamar']
  const status = estados.includes(resultado) ? resultado : 'volver_a_llamar'

  let nextCall: string | null = null
  if (status === 'volver_a_llamar') {
    const f = r.fecha_rellamada ? new Date(r.fecha_rellamada) : null
    nextCall = f && !isNaN(f.getTime()) && f.getTime() > Date.now() ? f.toISOString() : horas(24)
  }

  if (status === 'no_llamar') {
    await supabaseAdmin.from('do_not_call').upsert({ phone: contacto.phone, reason: `Lo pidió en llamada (${camp.name || 'campaña'})` })
  }

  // CRM: se crea o actualiza el lead cuando hay algo que seguir.
  let leadId: string | null = contacto.lead_id || null
  if (['interesado', 'cita', 'cerrado', 'volver_a_llamar'].includes(status)) {
    const leadStatus = status === 'cerrado' ? 'converted' : status === 'cita' ? 'qualified' : 'contacted'
    const tipoLead = ({ vendedor: 'vendedor', comprador: 'comprador', inversor: 'inversor', alquiler: 'alquiler' } as Record<string, string>)[(r.tipo || '').toLowerCase()]
      || GOALS[(camp.goal as Goal)]?.leadType || 'contacto'
    const nota = `📞 Campaña «${camp.name || ''}» — ${CONTACT_STATUS[status]} (${r.segundos}s, ${r.temperatura || 'sin temperatura'})` +
      `${r.zona ? ` · zona ${r.zona}` : ''}${r.presupuesto ? ` · presupuesto ${r.presupuesto}` : ''}: ${r.resumen}`
    const followUp = status === 'interesado' ? horas(48) : status === 'volver_a_llamar' ? nextCall : null
    const budget = Number(String(r.presupuesto || '').replace(/[^\d]/g, '')) || null

    const digitos = contacto.phone.replace(/\D/g, '').slice(-9)
    const { data: existentes } = await supabaseAdmin.from('leads').select('id, notes, status')
      .ilike('phone', `%${digitos}%`).order('created_at', { ascending: false }).limit(1)
    const lead = existentes?.[0]
    if (lead) {
      const actual = ORDEN_LEAD.indexOf(lead.status || 'new')
      await supabaseAdmin.from('leads').update({
        notes: [lead.notes, nota].filter(Boolean).join('\n\n').slice(0, 10000),
        last_contact_at: new Date().toISOString(),
        ...(ORDEN_LEAD.indexOf(leadStatus) > actual ? { status: leadStatus } : {}),
        ...(followUp ? { next_follow_up_at: followUp } : {}),
      }).eq('id', lead.id)
      leadId = String(lead.id)
    } else {
      const { data: nuevo, error } = await supabaseAdmin.from('leads').insert({
        name: r.nombre || contacto.name || 'Contacto campaña',
        phone: contacto.phone,
        type: tipoLead,
        source: camp.goal === 'publicidad' ? 'publicidad' : 'llamada',
        status: leadStatus,
        message: `Captado por llamada (campaña «${camp.name || ''}»)`,
        notes: nota,
        last_contact_at: new Date().toISOString(),
        next_follow_up_at: followUp,
        ...(budget ? { budget } : {}),
        scoring_result: r.temperatura === 'caliente' ? 85 : r.temperatura === 'templado' ? 60 : 35,
      }).select('id').single()
      if (error) console.error('Campaña: no se pudo crear el lead:', error.message)
      leadId = nuevo ? String(nuevo.id) : null
    }
  }

  const waFollow = await seguimientoWhatsApp(contacto, status, r.nombre).catch(() => null)

  await supabaseAdmin.from('call_contacts').update({
    status, next_call_at: nextCall, result_summary: r.resumen.slice(0, 2000),
    temperature: r.temperatura, lead_id: leadId,
    ...(waFollow ? { wa_followup_sent_at: waFollow } : {}),
    ...(r.nombre && !contacto.name ? { name: r.nombre } : {}),
  }).eq('id', contacto.id)

  if (['cita', 'cerrado', 'interesado'].includes(status)) {
    const icono = status === 'cerrado' ? '🏆' : status === 'cita' ? '📅' : '🔥'
    await sendTelegramNotification(
      `${icono} <b>Campaña: ${CONTACT_STATUS[status]}</b> — ${camp.name || ''}\n👤 ${r.nombre || contacto.name || 'sin nombre'} ${contacto.phone}\n` +
      `${r.zona ? `📍 ${r.zona} · ` : ''}${r.temperatura || ''}${r.presupuesto ? ` · 💶 ${r.presupuesto}` : ''}\n\n📝 ${r.resumen}`
    ).catch(() => {})
  }
  return status
}
