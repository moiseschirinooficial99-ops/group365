-- ═══════════════════════════════════════════════════════════════
-- ACCESO DE AGENTES con correo y contraseña (portal Equipo 360)
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces.
-- Solo crea una tabla nueva: no toca ninguna existente.
-- La contraseña va cifrada (scrypt) y separada de `agentes`.
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.agente_accesos (
  agente_id UUID PRIMARY KEY REFERENCES public.agentes(id) ON DELETE CASCADE,
  clave_hash TEXT,                          -- NULL = aún no ha creado su contraseña
  intentos INT NOT NULL DEFAULT 0,          -- fallos seguidos
  bloqueado_hasta TIMESTAMPTZ,              -- pausa tras 5 fallos
  recuperacion_at TIMESTAMPTZ,              -- último enlace de recuperación enviado
  ultimo_acceso TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Solo la API (service role) toca esta tabla
ALTER TABLE public.agente_accesos ENABLE ROW LEVEL SECURITY;
