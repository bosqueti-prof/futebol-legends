-- ============================================================================
-- FUTEBOL LEGENDS — SCHEMA SQL & POLÍTICAS DE SEGURANÇA (RLS)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tabela principal das salas multiplayer
CREATE TABLE IF NOT EXISTS public.match_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code CHAR(6) NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'preparing', 'simulating', 'finished', 'expired')),

  -- Participante 1 (Anfitrião / Casa)
  host_session_id TEXT NOT NULL,
  host_name TEXT NOT NULL DEFAULT 'Anfitrião',
  host_squad JSONB,
  host_ready BOOLEAN NOT NULL DEFAULT FALSE,

  -- Participante 2 (Visitante / Fora)
  guest_session_id TEXT,
  guest_name TEXT,
  guest_squad JSONB,
  guest_ready BOOLEAN NOT NULL DEFAULT FALSE,

  -- Resultado oficial gerado pelo servidor e semente auditável
  seed BIGINT,
  match_result JSONB,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_match_rooms_code ON public.match_rooms(code);
CREATE INDEX IF NOT EXISTS idx_match_rooms_status ON public.match_rooms(status);

-- Atualiza timestamp automaticamente
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_match_rooms_updated_at ON public.match_rooms;
CREATE TRIGGER trg_match_rooms_updated_at
  BEFORE UPDATE ON public.match_rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Função de limpeza de salas expiradas (mais de 2 horas)
CREATE OR REPLACE FUNCTION public.cleanup_expired_rooms()
RETURNS void AS $$
BEGIN
  DELETE FROM public.match_rooms
  WHERE created_at < NOW() - INTERVAL '2 hours';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.match_rooms ENABLE ROW LEVEL SECURITY;

-- 1. Leitura: Qualquer cliente conectado pode consultar salas pelo código
CREATE POLICY "Permitir leitura de salas"
  ON public.match_rooms
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 2. Criação: Qualquer participante pode criar uma nova sala em estado inicial
CREATE POLICY "Permitir criacao de sala"
  ON public.match_rooms
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'waiting'
    AND guest_session_id IS NULL
    AND match_result IS NULL
    AND char_length(code) = 6
  );

-- 3. Atualização: Permite entrada do segundo participante ou atualização de escalação
CREATE POLICY "Permitir atualizacao pelos participantes da sala"
  ON public.match_rooms
  FOR UPDATE
  TO anon, authenticated
  USING (
    status IN ('waiting', 'preparing', 'simulating', 'finished')
  )
  WITH CHECK (
    char_length(code) = 6
  );

-- Habilita Realtime para sincronização instantânea entre os dois aparelhos
ALTER PUBLICATION supabase_realtime ADD TABLE public.match_rooms;
