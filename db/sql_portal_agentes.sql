-- ═══════════════════════════════════════════════════════════════
-- PORTAL DEL AGENTE (Equipo 360 v2): tareas, avisos, reuniones,
-- clientes que suben los agentes, formación y objetivos.
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces.
-- Solo amplía la tabla agentes (creada el 13-dic) y crea tablas nuevas.
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE public.agentes ADD COLUMN IF NOT EXISTS portal_version INT NOT NULL DEFAULT 1;  -- subirlo invalida su enlace
ALTER TABLE public.agentes ADD COLUMN IF NOT EXISTS mentor TEXT;
ALTER TABLE public.agentes ADD COLUMN IF NOT EXISTS formacion JSONB NOT NULL DEFAULT '{}'::jsonb; -- {paso: fecha}
ALTER TABLE public.agentes ADD COLUMN IF NOT EXISTS objetivos JSONB NOT NULL DEFAULT '{}'::jsonb; -- {captaciones: 2, ...}

-- Tareas que José Luis o Moisés asignan (una fila por agente)
CREATE TABLE IF NOT EXISTS public.agente_tareas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  agente_id UUID NOT NULL REFERENCES public.agentes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'otra'
    CHECK (tipo IN ('llamada', 'visita', 'seguimiento', 'captacion', 'formacion', 'otra')),
  titulo TEXT NOT NULL,
  detalle TEXT,
  cliente_nombre TEXT,
  cliente_telefono TEXT,
  fecha_limite TIMESTAMPTZ,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'hecha', 'cancelada')),
  resultado TEXT,
  creado_por TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agente_tareas_agente ON public.agente_tareas (agente_id, estado);

-- Avisos del equipo (agente_id NULL = para todos)
CREATE TABLE IF NOT EXISTS public.equipo_avisos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  agente_id UUID REFERENCES public.agentes(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  mensaje TEXT,
  creado_por TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Reuniones (Google Meet). agente_ids NULL = todo el equipo
CREATE TABLE IF NOT EXISTS public.equipo_reuniones (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  titulo TEXT NOT NULL,
  descripcion TEXT,
  fecha TIMESTAMPTZ NOT NULL,
  duracion_min INT NOT NULL DEFAULT 60,
  meet_url TEXT,
  agente_ids UUID[],
  creado_por TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_equipo_reuniones_fecha ON public.equipo_reuniones (fecha);

-- Clientes que sube cada agente (también entran en leads del CRM)
CREATE TABLE IF NOT EXISTS public.agente_clientes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  agente_id UUID NOT NULL REFERENCES public.agentes(id) ON DELETE CASCADE,
  lead_id TEXT,
  nombre TEXT NOT NULL,
  telefono TEXT,
  tipo TEXT NOT NULL DEFAULT 'comprador' CHECK (tipo IN ('comprador', 'vendedor', 'inversor', 'alquiler')),
  zona TEXT,
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agente_clientes_agente ON public.agente_clientes (agente_id);

ALTER TABLE public.agente_tareas    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipo_avisos    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipo_reuniones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agente_clientes  ENABLE ROW LEVEL SECURITY;
