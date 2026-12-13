// Solo servidor: enlace de alta, enlace personal del portal del agente y avisos por WhatsApp.
import { createHmac } from 'crypto'
import { NextRequest } from 'next/server'
import { safeEqual } from './adminAuth'
import { supabaseAdmin } from './supabase'
import { sendWhatsAppMessage, sendWhatsAppTemplate } from './notifications'
import type { Agente } from './equipo'

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.group360iniciativas.com').replace(/\/$/, '')
export const PORTAL_COOKIE = 'agente_portal'

// ── Enlace de alta ───────────────────────────────────
// Se cambia con EQUIPO_INVITE_CODE en Vercel (al cambiarlo, el enlace anterior deja de funcionar).
export function codigoInvitacion(): string {
  return (process.env.EQUIPO_INVITE_CODE || 'G360-EQUIPO').trim()
}
export function codigoValido(c: string | null | undefined): boolean {
  return safeEqual((c || '').trim(), codigoInvitacion())
}

// ── Enlace personal del portal ───────────────────────
// Token firmado "id.version.firma": no se guarda en la base de datos y se puede
// volver a enviar cuando haga falta. Subir portal_version invalida los anteriores.
function secreto(): string {
  const s = process.env.EQUIPO_PORTAL_SECRET || process.env.ADMIN_SECRET
  if (!s) throw new Error('Falta EQUIPO_PORTAL_SECRET o ADMIN_SECRET')
  return s
}
function firma(id: string, version: number): string {
  return createHmac('sha256', secreto()).update(`agente:${id}:${version}`).digest('base64url').slice(0, 32)
}
export function tokenPortal(a: Pick<Agente, 'id' | 'portal_version'>): string {
  const v = a.portal_version || 1
  return `${a.id}.${v}.${firma(a.id, v)}`
}
export function enlacePortal(a: Pick<Agente, 'id' | 'portal_version'>): string {
  return `${SITE}/equipo/entrar/${tokenPortal(a)}`
}

export async function agenteDesdeToken(token: string | null | undefined): Promise<Agente | null> {
  const partes = (token || '').split('.')
  if (partes.length !== 3) return null
  const [id, vStr, f] = partes
  const v = Number(vStr)
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(v) || v < 1) return null
  if (!safeEqual(f, firma(id, v))) return null
  const { data } = await supabaseAdmin.from('agentes').select('*').eq('id', id).single()
  if (!data || (data.portal_version || 1) !== v || data.estado === 'baja') return null
  return data as Agente
}

export async function agenteDesdeRequest(req: NextRequest): Promise<Agente | null> {
  return agenteDesdeToken(req.cookies.get(PORTAL_COOKIE)?.value)
}

export const cookiePortal = (token: string) => ({
  name: PORTAL_COOKIE,
  value: token,
  httpOnly: true,
  secure: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24 * 120,
})

// ── WhatsApp al agente ───────────────────────────────
// Plantillas aprobadas en Meta (cuenta del 611). Mientras no estén aprobadas,
// se intenta texto libre (solo llega si el agente escribió en las últimas 24 h).
const TPL_BIENVENIDA = process.env.WHATSAPP_TEMPLATE_AGENTE_BIENVENIDA || 'g360_bienvenida_agente'
const TPL_AVISO = process.env.WHATSAPP_TEMPLATE_AGENTE_AVISO || 'g360_aviso_equipo'
export const PAYLOAD_AUDIO_BIENVENIDA = 'G360_AUDIO_BIENVENIDA'

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || n

export async function whatsappBienvenida(a: Agente): Promise<boolean> {
  const token = tokenPortal(a)
  const ok = await sendWhatsAppTemplate(a.telefono, TPL_BIENVENIDA, 'es', [primerNombre(a.nombre)], [
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: token }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: PAYLOAD_AUDIO_BIENVENIDA }] },
  ])
  if (ok) return true
  await sendWhatsAppMessage(
    a.telefono,
    `Hola ${primerNombre(a.nombre)}, ¡bienvenido/a al Equipo 360 de GROUP 360! 🎉\n\nTu portal del agente (contrato, formación y tareas):\n${enlacePortal(a)}`,
  )
  return false
}

// novedad: frase corta, p. ej. "nueva tarea: llamar a Marta (comprador Salou)"
export async function whatsappAviso(a: Agente, novedad: string): Promise<boolean> {
  const texto = novedad.replace(/\s+/g, ' ').trim().slice(0, 300)
  const ok = await sendWhatsAppTemplate(a.telefono, TPL_AVISO, 'es', [primerNombre(a.nombre), texto], [
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: tokenPortal(a) }] },
  ])
  if (ok) return true
  await sendWhatsAppMessage(a.telefono, `Hola ${primerNombre(a.nombre)}, novedad en el Equipo 360: ${texto}\n\nTu portal: ${enlacePortal(a)}`)
  return false
}

// Agentes destinatarios: ids concretos o todo el equipo en formación/activo
export async function destinatarios(ids: string[] | null | undefined): Promise<Agente[]> {
  let q = supabaseAdmin.from('agentes').select('*')
  q = ids && ids.length ? q.in('id', ids) : q.in('estado', ['formacion', 'activo'])
  const { data } = await q
  return ((data || []) as Agente[]).filter(a => a.estado !== 'baja')
}
