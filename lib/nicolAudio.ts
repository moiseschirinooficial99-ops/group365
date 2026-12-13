// Notas de voz de WhatsApp con la voz de Nicol (ElevenLabs).
// WhatsApp solo deja enviar audio libre dentro de las 24 h desde el último
// mensaje del contacto: por eso se usa cuando el agente responde o pulsa un botón.
import { normalizePhone } from './notifications'
import { WA_GRAPH_VERSION } from './config'

const WA_GRAPH = `https://graph.facebook.com/${WA_GRAPH_VERSION}`
const NICOL_AGENT_ID = process.env.ELEVENLABS_NICOL_AGENT_ID || 'agent_3301m9mttbn2fx18zv69b5fsqz07'
let vozCache: string | null = null

async function vozNicol(key: string): Promise<string | null> {
  if (process.env.ELEVENLABS_NICOL_VOICE_ID) return process.env.ELEVENLABS_NICOL_VOICE_ID
  if (vozCache) return vozCache
  const r = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${NICOL_AGENT_ID}`, { headers: { 'xi-api-key': key } })
  if (!r.ok) return null
  const d = await r.json().catch(() => null)
  vozCache = d?.conversation_config?.tts?.voice_id || null
  return vozCache
}

async function sintetizar(texto: string): Promise<{ audio: ArrayBuffer; mime: string } | null> {
  const key = process.env.ELEVENLABS_API_KEY
  if (!key) return null
  const voz = await vozNicol(key)
  if (!voz) return null
  // Primero OGG/Opus (WhatsApp lo muestra como nota de voz); si no, MP3
  for (const [formato, mime] of [['opus_48000_64', 'audio/ogg'], ['mp3_44100_128', 'audio/mpeg']] as const) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}?output_format=${formato}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: texto,
        model_id: process.env.ELEVENLABS_TTS_MODEL || 'eleven_multilingual_v2',
        // Menos estabilidad + algo de estilo = entonación más humana y menos "locutora"
        voice_settings: { stability: 0.38, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
      }),
    })
    if (r.ok) return { audio: await r.arrayBuffer(), mime }
  }
  return null
}

export async function enviarAudioNicol(telefono: string, texto: string): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN
  const phoneId = process.env.WHATSAPP_PHONE_ID
  const to = normalizePhone(telefono)
  if (!token || !phoneId || !to) return false
  try {
    const s = await sintetizar(texto)
    if (!s) return false
    const form = new FormData()
    form.append('messaging_product', 'whatsapp')
    form.append('type', s.mime)
    form.append('file', new Blob([s.audio], { type: s.mime }), s.mime === 'audio/ogg' ? 'nicol.ogg' : 'nicol.mp3')
    const up = await fetch(`${WA_GRAPH}/${phoneId}/media`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
    const media = await up.json().catch(() => null)
    if (!up.ok || !media?.id) return false
    const enviar = (audio: Record<string, any>) =>
      fetch(`${WA_GRAPH}/${phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'audio', audio }),
      })
    let r = await enviar(s.mime === 'audio/ogg' ? { id: media.id, voice: true } : { id: media.id })
    if (!r.ok && s.mime === 'audio/ogg') r = await enviar({ id: media.id })
    return r.ok
  } catch {
    return false
  }
}

export const textoBienvenidaNicol = (nombre: string) =>
  `¡Hola ${nombre}! Soy Nicol, la asistente de GROUP 360. Te doy la bienvenida al Equipo 360. ` +
  `En tu portal del agente tienes tu contrato, tu plan de formación y tus primeras tareas. ` +
  `José Luis y el equipo te acompañarán desde el primer día. Cualquier duda, escríbenos por aquí. ¡Mucho éxito!`

// Audio en las respuestas del bot de WhatsApp a clientes.
// Activo por defecto; NICOL_AUDIO_CLIENTES=0 en Vercel lo apaga sin tocar código.
export const audioClientesActivo = () => process.env.NICOL_AUDIO_CLIENTES !== '0'

// Versión para leer en voz alta: sin enlaces, sin formato de WhatsApp y sin emojis.
export function textoHablado(texto: string): string {
  return texto
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_~`]/g, '')
    .replace(new RegExp('[\\p{Extended_Pictographic}\\uFE0F\\u200D]', 'gu'), '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Números y símbolos dichos como los diría una persona
function normalizarParaVoz(t: string): string {
  return t
    .replace(/(\d)\s?€/g, '$1 euros').replace(/€\s?(\d[\d.,]*)/g, '$1 euros')
    .replace(/(\d)\s?%/g, '$1 por ciento')
    .replace(/m²|m2\b/g, ' metros cuadrados')
    .replace(/\bNPL\b/g, 'ene pe ele')
    .replace(/\bRETA\b/g, 'el reta')
    .replace(/\bh\b/g, 'horas')
}

// Convierte la respuesta escrita en lo que diría Nicol en una nota de voz real:
// frases naturales, sin leer enlaces ni listas, mismo idioma y mismo contenido.
// Si la IA no responde, se usa la versión limpia del texto.
export async function guionHablado(textoEscrito: string, contexto: 'cliente' | 'equipo' = 'cliente'): Promise<string> {
  const base = normalizarParaVoz(textoHablado(textoEscrito))
  if (!process.env.ANTHROPIC_API_KEY) return base
  try {
    const { callAnthropic } = await import('@/app/api/anthropic')
    const guion = await callAnthropic([
      {
        role: 'system',
        content:
          `Conviertes un mensaje de WhatsApp en el guion de una NOTA DE VOZ que grabará Nicol, asistente de GROUP 360, hablando con ${contexto === 'equipo' ? 'un agente de su propio equipo (tono de compañera, tuteo)' : 'un cliente (tono cercano y profesional)'}.\n` +
          '- Mismo idioma y MISMO contenido: no añadas datos, precios, fechas ni promesas nuevas, y no quites ninguno importante.\n' +
          '- Que suene hablado y natural: frases cortas, alguna conexión natural ("mira", "pues", "vale"), sin sonar a locutora ni exagerar.\n' +
          '- Nunca leas enlaces, emails ni códigos: di "te lo dejo escrito aquí abajo".\n' +
          '- Cifras como se dicen: "doscientos mil euros", "a las once".\n' +
          '- Máximo 70 palabras. Devuelve SOLO el guion, sin comillas ni explicaciones.',
      },
      { role: 'user', content: textoEscrito },
    ], 'claude-haiku-4-5-20251001', 220)
    const limpio = normalizarParaVoz(textoHablado(String(guion || '')))
    return limpio.length >= 15 ? limpio : base
  } catch {
    return base
  }
}
