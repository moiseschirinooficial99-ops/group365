// Solo servidor: foto de perfil de los agentes. Almacén privado de Supabase con un
// archivo por agente (<id>.jpg); se sirve por /api/equipo/foto/<id> con sesión iniciada.
import { supabaseAdmin } from './supabase'

const BUCKET = 'agentes-fotos'
export const FOTO_MAX = 600 * 1024

// { id: url } de quienes tienen foto. La versión cambia al subir otra, para refrescar la caché.
export async function fotosAgentes(): Promise<Record<string, string>> {
  const { data } = await supabaseAdmin.storage.from(BUCKET).list('', { limit: 1000 })
  return Object.fromEntries((data || []).filter(f => f.name.endsWith('.jpg')).map(f => {
    const id = f.name.slice(0, -4)
    return [id, `/api/equipo/foto/${id}?v=${Date.parse(f.updated_at || '') || 0}`]
  }))
}

export async function guardarFoto(id: string, jpg: Buffer): Promise<boolean> {
  const subir = () => supabaseAdmin.storage.from(BUCKET).upload(`${id}.jpg`, jpg, { contentType: 'image/jpeg', upsert: true })
  let { error } = await subir()
  if (error && /bucket/i.test(error.message)) { // primera foto de todas: se crea el almacén (privado)
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false, fileSizeLimit: FOTO_MAX, allowedMimeTypes: ['image/jpeg'] })
    error = (await subir()).error
  }
  if (error) console.error('[equipo] foto:', error.message)
  return !error
}

export async function leerFoto(id: string): Promise<ArrayBuffer | null> {
  const { data } = await supabaseAdmin.storage.from(BUCKET).download(`${id}.jpg`)
  return data ? data.arrayBuffer() : null
}
