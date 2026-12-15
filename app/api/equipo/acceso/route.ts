import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { agenteDesdeRequest, cookiePortal, tokenPortal } from '@/lib/equipoServer'
import { CLAVE_MAX, comprobarClave, errorClave, guardarClave } from '@/lib/claveAgente'
import { clientIp, rateLimited } from '@/lib/leadInput'

const MAX_FALLOS = 5
const PAUSA_MIN = 15
const INCORRECTO = 'Correo o contraseña incorrectos.'
const esperar = () => NextResponse.json({ error: `Demasiados intentos. Espera ${PAUSA_MIN} minutos o recupera tu acceso.` }, { status: 429 })

// POST { email, clave } — entrar en el portal
export async function POST(req: NextRequest) {
  if (rateLimited(`equipo-login:${clientIp(req.headers)}`, 20, PAUSA_MIN * 60 * 1000)) return esperar()
  const body = await req.json().catch(() => ({}))
  const email = String(body?.email || '').trim().toLowerCase().slice(0, 160)
  const clave = typeof body?.clave === 'string' ? body.clave : ''
  if (!email || !clave || clave.length > CLAVE_MAX) return NextResponse.json({ error: INCORRECTO }, { status: 401 })

  const { data: a } = await supabaseAdmin.from('agentes').select('id, estado, portal_version').eq('email', email).maybeSingle()
  const { data: acceso, error } = a
    ? await supabaseAdmin.from('agente_accesos').select('clave_hash, intentos, bloqueado_hasta').eq('agente_id', a.id).maybeSingle()
    : { data: null, error: null }
  if (error) {
    console.error('[equipo] acceso:', error.message)
    return NextResponse.json({ error: 'El acceso no está disponible ahora mismo. Inténtalo en unos minutos.' }, { status: 503 })
  }
  if (acceso?.bloqueado_hasta && new Date(acceso.bloqueado_hasta) > new Date()) return esperar()

  const correcta = await comprobarClave(clave, acceso?.clave_hash)
  if (!a || !correcta || a.estado === 'baja') {
    if (a && acceso?.clave_hash && !correcta) {
      const intentos = (acceso.intentos || 0) + 1
      const bloquear = intentos >= MAX_FALLOS
      await supabaseAdmin.from('agente_accesos').update({
        intentos: bloquear ? 0 : intentos,
        bloqueado_hasta: bloquear ? new Date(Date.now() + PAUSA_MIN * 60 * 1000).toISOString() : null,
      }).eq('agente_id', a.id)
    }
    return NextResponse.json({ error: INCORRECTO }, { status: 401 })
  }

  await supabaseAdmin.from('agente_accesos')
    .update({ intentos: 0, bloqueado_hasta: null, ultimo_acceso: new Date().toISOString() }).eq('agente_id', a.id)
  const res = NextResponse.json({ ok: true })
  res.cookies.set(cookiePortal(tokenPortal(a)))
  return res
}

// PUT { clave } — crear o cambiar la contraseña (hay que estar dentro del portal)
export async function PUT(req: NextRequest) {
  const a = await agenteDesdeRequest(req)
  if (!a) return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
  const { clave } = await req.json().catch(() => ({ clave: '' }))
  const mal = errorClave(clave)
  if (mal) return NextResponse.json({ error: mal }, { status: 400 })
  if (!(await guardarClave(a.id, clave))) return NextResponse.json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
