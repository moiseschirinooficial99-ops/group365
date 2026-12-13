// Solo servidor: código del enlace de alta del equipo.
import { safeEqual } from './adminAuth'

// Se cambia con EQUIPO_INVITE_CODE en Vercel (al cambiarlo, el enlace
// anterior deja de funcionar).
export function codigoInvitacion(): string {
  return (process.env.EQUIPO_INVITE_CODE || 'G360-EQUIPO').trim()
}

export function codigoValido(c: string | null | undefined): boolean {
  return safeEqual((c || '').trim(), codigoInvitacion())
}
