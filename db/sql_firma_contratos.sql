-- ═══════════════════════════════════════════════════════════════
-- FIRMA ELECTRÓNICA DEL ACUERDO AGENTE 360 (portal del agente)
-- Un contrato por agente: firma el agente en su portal y luego
-- GROUP 360 contrafirma desde /admin/equipo. Se guardan las evidencias.
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces.
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.agente_contratos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  agente_id UUID NOT NULL UNIQUE REFERENCES public.agentes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'acuerdo_agente',
  datos_json JSONB NOT NULL,          -- datos exactos del contrato firmado (congelados)
  doc_hash TEXT NOT NULL,             -- SHA-256 del texto firmado
  -- Firma del agente
  firma_agente TEXT NOT NULL,         -- imagen PNG (data URL)
  nombre_firmante_agente TEXT NOT NULL,
  firmado_agente_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  agente_ip TEXT,
  agente_ua TEXT,
  -- Contrafirma de GROUP 360
  firma_g360 TEXT,
  firmante_g360 TEXT,
  firmado_g360_at TIMESTAMPTZ,
  g360_ip TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.agente_contratos ENABLE ROW LEVEL SECURITY;
