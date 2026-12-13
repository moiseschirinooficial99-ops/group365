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
  portal_version?: number
  mentor?: string | null
  formacion?: Record<string, string>
  objetivos?: Partial<Record<ObjetivoId, number>>
}

// ── Tareas ───────────────────────────────────────────
export const TIPOS_TAREA = ['llamada', 'visita', 'seguimiento', 'captacion', 'formacion', 'otra'] as const
export type TipoTarea = typeof TIPOS_TAREA[number]
export const TIPO_TAREA_LABEL: Record<TipoTarea, string> = {
  llamada: '📞 Llamada',
  visita: '🏠 Visita',
  seguimiento: '🔁 Seguimiento',
  captacion: '🤝 Captación',
  formacion: '🎓 Formación',
  otra: '📌 Otra',
}

export type Tarea = {
  id: string
  agente_id: string
  tipo: TipoTarea
  titulo: string
  detalle: string | null
  cliente_nombre: string | null
  cliente_telefono: string | null
  fecha_limite: string | null
  estado: 'pendiente' | 'hecha' | 'cancelada'
  resultado: string | null
  creado_por: string | null
  created_at: string
  completed_at: string | null
}

export type Aviso = { id: string; agente_id: string | null; titulo: string; mensaje: string | null; creado_por: string | null; created_at: string }
export type Reunion = {
  id: string; titulo: string; descripcion: string | null; fecha: string; duracion_min: number
  meet_url: string | null; agente_ids: string[] | null; creado_por: string | null
}
export type ClienteAgente = {
  id: string; agente_id: string; lead_id: string | null; nombre: string; telefono: string | null
  tipo: 'comprador' | 'vendedor' | 'inversor' | 'alquiler'; zona: string | null; notas: string | null; created_at: string
}

// Quién envía desde el panel
export const REMITENTES = ['José Luis', 'Moisés'] as const

// ── Formación (Programa de Formación y Desarrollo 360, cláusula 5ª) ──
export const FORMACION_PASOS = [
  { id: 'bienvenida', titulo: 'Reunión de bienvenida', detalle: 'Conoce el equipo, el método GROUP 360 y tu mentor.' },
  { id: 'contrato', titulo: 'Firma del Acuerdo Agente 360', detalle: 'Lee tu contrato en este portal y fírmalo con José Luis.' },
  { id: 'metodo', titulo: 'Método GROUP 360', detalle: 'Captación, valoración y encargos de venta.' },
  { id: 'legal', titulo: 'Legislación básica', detalle: 'Mediación, protección de datos y prevención del blanqueo de capitales.' },
  { id: 'herramientas', titulo: 'Herramientas', detalle: 'CRM, web, portales, WhatsApp y asistentes digitales.' },
  { id: 'negociacion', titulo: 'Negociación y cierre', detalle: 'Visitas, ofertas, arras y notaría.' },
  { id: 'primera_captacion', titulo: 'Primera captación acompañada', detalle: 'Con tu mentor a tu lado.' },
  { id: 'primera_visita', titulo: 'Primera visita acompañada', detalle: 'Con tu mentor a tu lado.' },
  { id: 'reta', titulo: 'Alta de autónomo (RETA)', detalle: 'Necesaria antes de firmar encargos o cobrar tu parte.' },
] as const

// ── Objetivos del mes ────────────────────────────────
export const OBJETIVOS = [
  { id: 'captaciones', label: 'Captaciones', tipo: 'captacion' },
  { id: 'visitas', label: 'Visitas', tipo: 'visita' },
  { id: 'llamadas', label: 'Llamadas', tipo: 'llamada' },
  { id: 'clientes', label: 'Clientes nuevos', tipo: null },
] as const
export type ObjetivoId = typeof OBJETIVOS[number]['id']
export const OBJETIVOS_POR_DEFECTO: Record<ObjetivoId, number> = { captaciones: 2, visitas: 6, llamadas: 30, clientes: 5 }

// ── Quiénes somos (texto editable: José Luis puede cambiarlo) ──
export const NOSOTROS = {
  mision:
    'Acompañar a cada cliente en la compra, venta e inversión inmobiliaria con un servicio honesto y profesional, apoyado en un equipo formado y en tecnología propia.',
  vision:
    'Ser el equipo inmobiliario de referencia en la Costa Dorada, donde cada agente crece con formación, acompañamiento y un plan real de carrera.',
  valores: [
    { titulo: 'Honestidad', texto: 'Con el cliente y entre nosotros, siempre.' },
    { titulo: 'Equipo', texto: 'Compartimos captaciones, conocimiento y resultados.' },
    { titulo: 'Formación continua', texto: 'Nadie deja de aprender en GROUP 360.' },
    { titulo: 'Resultados medibles', texto: 'Objetivos claros y seguimiento real.' },
  ],
  direccion: [
    { nombre: 'José Luis Jiménez', cargo: 'Director del equipo', detalle: 'Agente eXp Realty · GROUP 360 Iniciativas', iniciales: 'JL' },
    { nombre: 'Moisés Chirino', cargo: 'Tecnología y sistemas', detalle: 'MACD Studios · plataforma, CRM y asistentes IA', iniciales: 'MC' },
  ],
}

