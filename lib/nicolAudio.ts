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
      body: JSON.stringify({ text: texto, model_id: 'eleven_multilingual_v2' }),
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
