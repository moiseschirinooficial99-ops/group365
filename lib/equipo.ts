// ═══════════════════════════════════════════════════════
// EQUIPO 360 — agentes, estados y enlace de invitación
// ═══════════════════════════════════════════════════════
export const ESTADOS_AGENTE = ['pendiente', 'formacion', 'activo', 'baja'] as const
export type EstadoAgente = typeof ESTADOS_AGENTE[number]

export const ESTADO_AGENTE_LABEL: Record<EstadoAgente, string> = {
  pendiente: 'Pendiente',
  formacion: 'En formación',
  activo: 'Activo',
  baja: 'Baja',
}

export type Agente = {
  id: string
  nombre: string
  dni: string | null
  telefono: string
  email: string
  domicilio: string | null
  zona: string | null
  autonomo: boolean
  experiencia: string | null
  referido_por: string | null
  estado: EstadoAgente
  notas: string | null
  created_at: string
  aprobado_at: string | null
}

