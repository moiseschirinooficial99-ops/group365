-- ═══════════════════════════════════════════════════════════════
-- EQUIPO 360: agentes del equipo y quién trajo a quién (referidos)
-- Ejecutar en Supabase → SQL Editor (una sola vez)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.agentes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre TEXT NOT NULL,
  dni TEXT,
  telefono TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  domicilio TEXT,
  zona TEXT,
  autonomo BOOLEAN DEFAULT false,
  experiencia TEXT,
  -- Quién lo trajo al equipo (NULL = directamente GROUP 360)
  referido_por UUID REFERENCES public.agentes(id) ON DELETE SET NULL,
  -- pendiente → formacion → activo · baja
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'formacion', 'activo', 'baja')),
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  aprobado_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_agentes_estado ON public.agentes (estado);
CREATE INDEX IF NOT EXISTS idx_agentes_referido ON public.agentes (referido_por);

-- Solo la API (service role) toca esta tabla
ALTER TABLE public.agentes ENABLE ROW LEVEL SECURITY;
