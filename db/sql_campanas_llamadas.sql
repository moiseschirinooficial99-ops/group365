-- ═══════════════════════════════════════════════════════
-- CAMPAÑAS DE LLAMADAS (Alejandra llama a una base de datos)
--
-- 1. call_campaigns: cada base de datos que se importa (captación de vendedores,
--    compradores, reactivar antiguos clientes…).
-- 2. call_contacts: un contacto por fila, con su estado, intentos y el resultado
--    de la llamada (resumen, temperatura, lead creado en el CRM).
-- 3. do_not_call: quien pide que no le llamen no vuelve a entrar en ninguna campaña.
--
-- EJECUTAR en Supabase → SQL Editor (proyecto 360group). Es idempotente.
-- ═══════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS call_campaigns (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT NOT NULL,
  goal        TEXT NOT NULL DEFAULT 'publicidad'
              CHECK (goal IN ('publicidad', 'captacion', 'comprador', 'reactivacion', 'inversor')),
  motive      TEXT,            -- frase que Alejandra dice al presentarse ("te llamo porque…")
  consent_origin TEXT NOT NULL, -- de dónde salen los datos (formularios web, antiguos clientes…)
  status      TEXT NOT NULL DEFAULT 'pausada'
              CHECK (status IN ('activa', 'pausada', 'terminada')),
  max_attempts INT NOT NULL DEFAULT 3,
  first_channel TEXT NOT NULL DEFAULT 'whatsapp'   -- whatsapp = primero un WhatsApp y se llama después
              CHECK (first_channel IN ('whatsapp', 'llamada')),
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS call_contacts (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  campaign_id     UUID NOT NULL REFERENCES call_campaigns(id) ON DELETE CASCADE,
  name            TEXT,
  phone           TEXT NOT NULL,          -- +34XXXXXXXXX
  zone            TEXT,
  notes           TEXT,
  status          TEXT NOT NULL DEFAULT 'pendiente'
                  CHECK (status IN ('pendiente', 'whatsapp_enviado', 'en_conversacion', 'llamando', 'no_contesta', 'volver_a_llamar',
                                    'interesado', 'cita', 'cerrado', 'no_interesa', 'no_llamar', 'error')),
  attempts        INT NOT NULL DEFAULT 0,
  next_call_at    TIMESTAMPTZ,            -- cuándo se puede volver a llamar
  last_call_at    TIMESTAMPTZ,
  conversation_id TEXT,                   -- id de ElevenLabs de la última llamada
  result_summary  TEXT,
  temperature     TEXT,                   -- caliente | templado | frío
  lead_id         TEXT,                   -- lead creado o actualizado en el CRM
  wa_intro_sent_at    TIMESTAMPTZ,        -- WhatsApp de primer contacto (bases antiguas)
  wa_missed_sent_at   TIMESTAMPTZ,        -- WhatsApp "te he llamado" (una sola vez)
  wa_followup_sent_at TIMESTAMPTZ,        -- WhatsApp de seguimiento tras hablar
  created_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (campaign_id, phone)
);

CREATE INDEX IF NOT EXISTS idx_call_contacts_cola ON call_contacts(campaign_id, status, next_call_at);
CREATE INDEX IF NOT EXISTS idx_call_contacts_conv ON call_contacts(conversation_id);
CREATE INDEX IF NOT EXISTS idx_call_contacts_phone ON call_contacts(phone);
CREATE INDEX IF NOT EXISTS idx_call_contacts_wa_intro ON call_contacts(wa_intro_sent_at);

CREATE TABLE IF NOT EXISTS do_not_call (
  phone      TEXT PRIMARY KEY,            -- +34XXXXXXXXX
  reason     TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Sin políticas públicas: solo el servidor (service role) lee y escribe.
ALTER TABLE call_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_contacts  ENABLE ROW LEVEL SECURITY;
ALTER TABLE do_not_call    ENABLE ROW LEVEL SECURITY;
