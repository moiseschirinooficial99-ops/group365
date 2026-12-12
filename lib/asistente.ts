import Anthropic from '@anthropic-ai/sdk'
import { supabaseAdmin } from '@/lib/supabase'
import { crearCita, fmtFecha, parseFechaMadrid } from '@/lib/citas'
import { telefonoE164 } from '@/lib/voz'
import { CONTACT_STATUS } from '@/lib/campanas'

// Asistente del panel: revisa mensajes, CRM, agenda, campañas de llamadas y marketing,
// y propone (o hace, si se le pide) el siguiente paso. Nunca envía mensajes a clientes:
// redacta y la persona del panel los envía.

const MODEL = 'claude-opus-5-5'

const hoyMadrid = () => new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'full', timeStyle: 'short' })

export const SYSTEM = `Eres el asistente interno de GROUP 360 INICIATIVAS (inmobiliaria en la Costa Dorada: Cambrils, Salou, Reus, Tarragona…).
José Luis Jiménez es el agente que hace las visitas y cierra. Te usa el equipo desde el panel de control.
Hoy es ${hoyMadrid()} (hora de Madrid).

Tu trabajo: estar pendiente de todo y decir qué hacer ahora.
- Mensajes de WhatsApp sin contestar: quién espera respuesta y desde cuándo. Si te lo piden, redacta la respuesta (corta, cercana, en el idioma del cliente).
- CRM: leads nuevos sin tocar, seguimientos vencidos, leads calientes. Mueve fases o pon seguimientos solo cuando te lo pidan.
- Agenda: visitas y llamadas de hoy y próximos días; huecos libres.
- Campañas de llamadas de Alejandra: cuántas llamadas, interesados, citas y cierres; qué contactos hay que trabajar a mano.
- Captación: propietarios interesados en vender (leads tipo vendedor y campañas de captación).
- Marketing y vídeos: propiedades sin descripción, sin fotos o sin vídeo; vídeos fallidos; ideas de publicaciones, guiones de reels y textos de anuncios.

Cómo respondes:
- En español, directo y ordenado por prioridad. Primero lo urgente.
- Usa siempre las herramientas para dar datos reales; nunca inventes nombres, cifras ni citas.
- Cuando des una lista de tareas, que sea accionable ("Responder a María (Cambrils), escribe desde hace 3 h").
- No envías nada a clientes: redactas y la persona lo envía. Para crear citas o cambiar el CRM, confirma los datos y usa la herramienta.
- Formato breve con viñetas. Sin rodeos.`

export const TOOLS: Anthropic.Tool[] = [
  {
    name: 'parte_del_dia',
    description: 'Resumen del día: mensajes sin contestar, leads nuevos, seguimientos vencidos, citas de hoy y mañana, campañas y marketing pendiente. Úsalo para "qué hay hoy", "qué hago", "resumen".',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'mensajes_pendientes',
    description: 'Conversaciones de WhatsApp cuyo último mensaje es del cliente (esperan respuesta), con el texto y el tiempo de espera.',
    input_schema: { type: 'object', properties: { limite: { type: 'number', description: 'máximo de chats (por defecto 15)' } } },
  },
  {
    name: 'leer_chat',
    description: 'Últimos mensajes de una conversación de WhatsApp, para entender el contexto o redactar una respuesta.',
    input_schema: { type: 'object', properties: { telefono: { type: 'string' } }, required: ['telefono'] },
  },
  {
    name: 'buscar_leads',
    description: 'Busca leads del CRM por texto (nombre, teléfono, nota), fase o tipo.',
    input_schema: {
      type: 'object',
      properties: {
        texto: { type: 'string' },
        fase: { type: 'string', enum: ['new', 'contacted', 'qualified', 'converted', 'lost'] },
        tipo: { type: 'string', description: 'vendedor | comprador | inversor | alquiler | contacto' },
        solo_vencidos: { type: 'boolean', description: 'solo con seguimiento vencido' },
        limite: { type: 'number' },
      },
    },
  },
  {
    name: 'citas',
    description: 'Citas de la agenda (visitas, llamadas, reuniones) desde hoy hasta dentro de N días.',
    input_schema: { type: 'object', properties: { dias: { type: 'number', description: 'por defecto 7' } } },
  },
  {
    name: 'campanas',
    description: 'Estado de las campañas de llamadas de Alejandra y los contactos más recientes con interés, cita o cierre.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'marketing',
    description: 'Estado de marketing del inventario: propiedades activas sin descripción, con pocas fotos o sin vídeo, y vídeos en proceso o fallidos.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'actualizar_lead',
    description: 'Cambia la fase de un lead, añade una nota o programa el próximo seguimiento. Solo cuando el usuario lo pida.',
    input_schema: {
      type: 'object',
      properties: {
        lead_id: { type: 'string' },
        fase: { type: 'string', enum: ['new', 'contacted', 'qualified', 'converted', 'lost'] },
        nota: { type: 'string' },
        seguimiento_dias: { type: 'number', description: 'programar seguimiento dentro de N días' },
      },
      required: ['lead_id'],
    },
  },
  {
    name: 'crear_cita',
    description: 'Crea una cita en la agenda de José Luis (avisa por Telegram). Solo cuando el usuario lo pida y con fecha y hora claras.',
    input_schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string' }, telefono: { type: 'string' },
        fecha: { type: 'string', description: 'dd/mm' }, hora: { type: 'string', description: 'hh:mm' },
        tipo: { type: 'string', enum: ['visita', 'llamada', 'videollamada', 'reunion'] },
        lead_id: { type: 'string' }, notas: { type: 'string' },
      },
      required: ['nombre', 'fecha', 'hora', 'tipo'],
    },
  },
]

const hace = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} d`
}
const limpio = (s: string) => s.replace(/[%_,()]/g, ' ').trim().slice(0, 60)

async function mensajesPendientes(limite = 15) {
  const { data } = await supabaseAdmin.from('wa_conversations')
    .select('phone, message, direction, created_at').order('created_at', { ascending: false }).limit(1500)
  const ultimo = new Map<string, any>()
  for (const m of data || []) if (!ultimo.has(m.phone)) ultimo.set(m.phone, m)
  const pendientes = Array.from(ultimo.values()).filter(m => m.direction === 'inbound').slice(0, limite)
  const tels = pendientes.map(p => String(p.phone).replace(/\D/g, '').slice(-9))
  const { data: leads } = tels.length
    ? await supabaseAdmin.from('leads').select('id, name, phone, type, status').or(tels.map(t => `phone.ilike.%${t}%`).join(','))
    : { data: [] as any[] }
  return pendientes.map(p => {
    const d = String(p.phone).replace(/\D/g, '').slice(-9)
    const lead = (leads || []).find((l: any) => String(l.phone || '').includes(d))
    return { telefono: p.phone, nombre: lead?.name || null, lead_id: lead?.id || null, tipo: lead?.type || null, ultimo_mensaje: String(p.message).slice(0, 200), esperando: hace(p.created_at) }
  })
}

async function citas(dias = 7) {
  const desde = new Date(); desde.setHours(0, 0, 0, 0)
  const hasta = new Date(desde.getTime() + dias * 86400_000)
  const { data } = await supabaseAdmin.from('appointments').select('id, name, phone, kind, starts_at, status, notes, source')
    .gte('starts_at', desde.toISOString()).lt('starts_at', hasta.toISOString()).neq('status', 'cancelada')
    .order('starts_at', { ascending: true }).limit(60)
  return (data || []).map((c: any) => ({ ...c, cuando: fmtFecha(c.starts_at) }))
}

async function campanas() {
  const { data: camps } = await supabaseAdmin.from('call_campaigns').select('id, name, goal, status, created_at').order('created_at', { ascending: false }).limit(10)
  const { data: cs } = await supabaseAdmin.from('call_contacts').select('campaign_id, status').limit(50000)
  const { data: calientes } = await supabaseAdmin.from('call_contacts')
    .select('name, phone, zone, status, temperature, result_summary, last_call_at, campaign_id')
    .in('status', ['interesado', 'cita', 'cerrado', 'volver_a_llamar']).order('last_call_at', { ascending: false }).limit(15)
  return (camps || []).map((c: any) => {
    const stats: Record<string, number> = {}
    for (const x of cs || []) if (x.campaign_id === c.id) stats[CONTACT_STATUS[x.status] || x.status] = (stats[CONTACT_STATUS[x.status] || x.status] || 0) + 1
    return { ...c, resultados: stats, contactos_a_trabajar: (calientes || []).filter((k: any) => k.campaign_id === c.id) }
  })
}

async function marketing() {
  const { data: props } = await supabaseAdmin.from('properties').select('id, title, location, description, images, price').eq('is_active', true).limit(1000)
  const { data: vids } = await supabaseAdmin.from('property_videos').select('property_id, status, created_at').limit(5000)
  const conVideo = new Set((vids || []).filter((v: any) => v.status === 'generated').map((v: any) => v.property_id))
  const p = props || []
  const muestra = (arr: any[]) => arr.slice(0, 8).map(x => ({ id: x.id, titulo: x.title, zona: x.location }))
  const sinDesc = p.filter((x: any) => !x.description || String(x.description).length < 80)
  const pocasFotos = p.filter((x: any) => (x.images?.length || 0) < 5)
  const sinVideo = p.filter((x: any) => !conVideo.has(x.id))
  return {
    activas: p.length,
    sin_descripcion: { total: sinDesc.length, ejemplos: muestra(sinDesc) },
    menos_de_5_fotos: { total: pocasFotos.length, ejemplos: muestra(pocasFotos) },
    sin_video: { total: sinVideo.length, ejemplos: muestra(sinVideo) },
    videos_en_proceso: (vids || []).filter((v: any) => v.status === 'processing').length,
    videos_fallidos: (vids || []).filter((v: any) => v.status === 'failed').length,
  }
}

async function buscarLeads(i: any) {
  let q = supabaseAdmin.from('leads').select('id, name, phone, email, type, source, status, notes, scoring_result, next_follow_up_at, last_contact_at, created_at')
  if (i.texto) { const t = limpio(i.texto); q = q.or(`name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%,notes.ilike.%${t}%`) }
  if (i.fase) q = q.eq('status', i.fase)
  if (i.tipo) q = q.eq('type', i.tipo)
  if (i.solo_vencidos) q = q.lte('next_follow_up_at', new Date().toISOString()).not('status', 'in', '(converted,lost)')
  const { data } = await q.neq('type', 'newsletter').order('created_at', { ascending: false }).limit(Math.min(40, i.limite || 15))
  return (data || []).map((l: any) => ({ ...l, notes: l.notes ? String(l.notes).slice(-400) : null }))
}

async function parteDelDia() {
  const ayer = new Date(Date.now() - 86400_000).toISOString()
  const [pend, cit, nuevos, vencidos, camps, mkt] = await Promise.all([
    mensajesPendientes(10), citas(2),
    supabaseAdmin.from('leads').select('id, name, phone, type, source, created_at').eq('status', 'new').neq('type', 'newsletter').order('created_at', { ascending: false }).limit(15),
    supabaseAdmin.from('leads').select('id, name, phone, type, next_follow_up_at').lte('next_follow_up_at', new Date().toISOString()).not('status', 'in', '(converted,lost)').limit(15),
    campanas(), marketing(),
  ])
  const { count: leads24h } = await supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).gte('created_at', ayer)
  return {
    mensajes_sin_contestar: pend,
    citas_hoy_y_manana: cit,
    leads_nuevos_sin_tocar: nuevos.data || [],
    leads_ultimas_24h: leads24h || 0,
    seguimientos_vencidos: vencidos.data || [],
    campanas: camps.map((c: any) => ({ nombre: c.name, estado: c.status, resultados: c.resultados, a_trabajar: c.contactos_a_trabajar.length })),
    marketing: { activas: mkt.activas, sin_descripcion: mkt.sin_descripcion.total, menos_de_5_fotos: mkt.menos_de_5_fotos.total, sin_video: mkt.sin_video.total, videos_fallidos: mkt.videos_fallidos },
  }
}

export async function ejecutarHerramienta(nombre: string, i: any): Promise<unknown> {
  switch (nombre) {
    case 'parte_del_dia': return parteDelDia()
    case 'mensajes_pendientes': return mensajesPendientes(Math.min(40, i.limite || 15))
    case 'leer_chat': {
      const d = String(i.telefono || '').replace(/\D/g, '').slice(-9)
      if (d.length !== 9) return { error: 'Teléfono no válido' }
      const { data } = await supabaseAdmin.from('wa_conversations').select('message, direction, created_at')
        .ilike('phone', `%${d}`).order('created_at', { ascending: false }).limit(20)
      return (data || []).reverse().map((m: any) => `${m.direction === 'inbound' ? 'Cliente' : 'GROUP 360'} (${hace(m.created_at)}): ${String(m.message).slice(0, 400)}`)
    }
    case 'buscar_leads': return buscarLeads(i)
    case 'citas': return citas(Math.min(60, i.dias || 7))
    case 'campanas': return campanas()
    case 'marketing': return marketing()
    case 'actualizar_lead': {
      const { data: lead } = await supabaseAdmin.from('leads').select('id, notes').eq('id', i.lead_id).maybeSingle()
      if (!lead) return { error: 'Lead no encontrado' }
      const cambios: Record<string, any> = {}
      if (i.fase) cambios.status = i.fase
      if (i.nota) cambios.notes = [lead.notes, `🤖 ${String(i.nota).slice(0, 1000)}`].filter(Boolean).join('\n\n').slice(0, 10000)
      if (i.seguimiento_dias) { const d = new Date(Date.now() + i.seguimiento_dias * 86400_000); d.setHours(10, 0, 0, 0); cambios.next_follow_up_at = d.toISOString() }
      if (!Object.keys(cambios).length) return { error: 'Nada que cambiar' }
      const { error } = await supabaseAdmin.from('leads').update(cambios).eq('id', i.lead_id)
      return error ? { error: error.message } : { ok: true, cambios: Object.keys(cambios) }
    }
    case 'crear_cita': {
      const inicio = parseFechaMadrid(String(i.fecha || ''), String(i.hora || ''))
      if (!inicio) return { error: 'Fecha u hora no válidas (dd/mm y hh:mm)' }
      const cita = await crearCita({
        name: String(i.nombre).slice(0, 60), starts_at: inicio, kind: i.tipo || 'visita',
        phone: i.telefono ? telefonoE164(String(i.telefono)) : null, lead_id: i.lead_id || null,
        notes: [i.notas, 'Creada por el asistente del panel'].filter(Boolean).join(' · '), source: 'panel',
      })
      return { ok: true, cuando: fmtFecha(cita.starts_at) }
    }
    default: return { error: `Herramienta desconocida: ${nombre}` }
  }
}

// Bucle de herramientas: el modelo pide datos, se los damos, y así hasta que responde.
export async function preguntarAsistente(mensajes: Anthropic.MessageParam[]): Promise<string> {
  const client = new Anthropic()
  const conv = [...mensajes]
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    const r = await client.messages.create({ model: MODEL, max_tokens: 4000, system: SYSTEM, tools: TOOLS, messages: conv })
    if (r.stop_reason !== 'tool_use') {
      return r.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('\n').trim() || 'Sin respuesta.'
    }
    conv.push({ role: 'assistant', content: r.content })
    const resultados: Anthropic.ToolResultBlockParam[] = []
    for (const b of r.content) {
      if (b.type !== 'tool_use') continue
      let salida: unknown
      try { salida = await ejecutarHerramienta(b.name, b.input || {}) } catch (e: any) { salida = { error: e.message } }
      resultados.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(salida).slice(0, 30000) })
    }
    conv.push({ role: 'user', content: resultados })
  }
  return 'He necesitado demasiados pasos. Pregúntame algo más concreto.'
}
