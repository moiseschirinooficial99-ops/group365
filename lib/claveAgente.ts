// Solo servidor: contraseña de los agentes del Equipo 360.
// Se guarda cifrada con scrypt en `agente_accesos`, nunca en `agentes`
// (esa tabla se lee entera desde el panel).
import { randomBytes, scrypt, timingSafeEqual } from 'crypto'
import { supabaseAdmin } from './supabase'

export const CLAVE_MIN = 8
export const CLAVE_MAX = 100
const LARGO = 64

const derivar = (clave: string, sal: Buffer) =>
  new Promise<Buffer>((ok, ko) => scrypt(clave.normalize('NFKC'), sal, LARGO, (e, k) => (e ? ko(e) : ok(k))))

export async function cifrarClave(clave: string): Promise<string> {
  const sal = randomBytes(16)
  return `scrypt$${sal.toString('base64')}$${(await derivar(clave, sal)).toString('base64')}`
}

// Sin hash guardado se calcula igualmente, para que el tiempo de respuesta
// no delate si un correo está o no en el equipo.
export async function comprobarClave(clave: string, guardado: string | null | undefined): Promise<boolean> {
  const [alg, sal, hash] = (guardado || '').split('$')
  const valido = alg === 'scrypt' && !!sal && !!hash
  const calculado = await derivar(clave, valido ? Buffer.from(sal, 'base64') : Buffer.alloc(16))
  if (!valido) return false
  const esperado = Buffer.from(hash, 'base64')
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado)
}

export function errorClave(clave: unknown): string | null {
  if (typeof clave !== 'string' || clave.length < CLAVE_MIN) return `La contraseña debe tener al menos ${CLAVE_MIN} caracteres.`
  if (clave.length > CLAVE_MAX) return 'La contraseña es demasiado larga.'
  return null
}

export async function guardarClave(agenteId: string, clave: string): Promise<boolean> {
  const { error } = await supabaseAdmin.from('agente_accesos').upsert({
    agente_id: agenteId,
    clave_hash: await cifrarClave(clave),
    intentos: 0,
    bloqueado_hasta: null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'agente_id' })
  if (error) console.error('[equipo] no se pudo guardar la clave:', error.message)
  return !error
}
