-- Миграция 002: Интеграция ботов (Telegram/MAX) с таблицей initiatives
-- Идеи 100-летия — Градосфера
-- Добавляет поддержку голосов, комментариев и пользователей из ботов

-- ============================================
-- 1. Дополнение таблицы initiatives
-- ============================================

ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS votes_count int NOT NULL DEFAULT 0;
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS comments_count int NOT NULL DEFAULT 0;
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'web';
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS author_name text;

-- Индексы для новых колонок
CREATE INDEX IF NOT EXISTS idx_initiatives_votes_count ON initiatives(votes_count DESC);
CREATE INDEX IF NOT EXISTS idx_initiatives_platform ON initiatives(platform);

-- ============================================
-- 2. Таблица голосов инициатив
-- ============================================

CREATE TABLE IF NOT EXISTS initiative_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id bigint NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
  voter_key text NOT NULL,
  platform text CHECK (platform IN ('telegram', 'max', 'web')),
  ton_wallet text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(initiative_id, voter_key)
);

CREATE INDEX IF NOT EXISTS idx_initiative_votes_initiative_id ON initiative_votes(initiative_id);
CREATE INDEX IF NOT EXISTS idx_initiative_votes_voter_key ON initiative_votes(voter_key);

-- Триггер пересчёта голосов
CREATE OR REPLACE FUNCTION recalculate_initiative_votes_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE initiatives SET votes_count = votes_count + 1 WHERE id = NEW.initiative_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE initiatives SET votes_count = GREATEST(votes_count - 1, 0) WHERE id = OLD.initiative_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_recalculate_initiative_votes_count ON initiative_votes;
CREATE TRIGGER trigger_recalculate_initiative_votes_count
  AFTER INSERT OR DELETE ON initiative_votes
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_votes_count();

-- ============================================
-- 3. Таблица комментариев инициатив
-- ============================================

CREATE TABLE IF NOT EXISTS initiative_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id bigint NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
  author_key text NOT NULL,
  author_name text NOT NULL,
  platform text,
  body text NOT NULL,
  is_official boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_initiative_comments_initiative_id ON initiative_comments(initiative_id);
CREATE INDEX IF NOT EXISTS idx_initiative_comments_created_at ON initiative_comments(created_at DESC);

-- Триггер пересчёта комментариев
CREATE OR REPLACE FUNCTION recalculate_initiative_comments_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE initiatives SET comments_count = comments_count + 1 WHERE id = NEW.initiative_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE initiatives SET comments_count = GREATEST(comments_count - 1, 0) WHERE id = OLD.initiative_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_recalculate_initiative_comments_count ON initiative_comments;
CREATE TRIGGER trigger_recalculate_initiative_comments_count
  AFTER INSERT OR DELETE ON initiative_comments
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_comments_count();

-- ============================================
-- 4. Таблица пользователей ботов
-- ============================================

CREATE TABLE IF NOT EXISTS bot_users (
  user_key text PRIMARY KEY,
  platform text NOT NULL CHECK (platform IN ('telegram', 'max')),
  external_id text NOT NULL,
  first_name text,
  last_name text,
  username text,
  ton_wallet text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bot_users_platform_external_id ON bot_users(platform, external_id);

-- ============================================
-- 5. Row Level Security (RLS)
-- ============================================

-- initiative_votes RLS
ALTER TABLE initiative_votes ENABLE ROW LEVEL SECURITY;

-- Публичное чтение голосов
CREATE POLICY "initiative_votes_public_read" ON initiative_votes
  FOR SELECT USING (true);

-- Вставка голосов через Edge Function (service_role) или публично для защиты от накрутки
CREATE POLICY "initiative_votes_insert" ON initiative_votes
  FOR INSERT
  WITH CHECK (true);

-- Удаление голосов через Edge Function
CREATE POLICY "initiative_votes_delete" ON initiative_votes
  FOR DELETE
  USING (true);

-- initiative_comments RLS
ALTER TABLE initiative_comments ENABLE ROW LEVEL SECURITY;

-- Публичное чтение комментариев
CREATE POLICY "initiative_comments_public_read" ON initiative_comments
  FOR SELECT USING (true);

-- Вставка комментариев
CREATE POLICY "initiative_comments_insert" ON initiative_comments
  FOR INSERT
  WITH CHECK (true);

-- Удаление комментариев
CREATE POLICY "initiative_comments_delete" ON initiative_comments
  FOR DELETE
  USING (true);

-- bot_users RLS
ALTER TABLE bot_users ENABLE ROW LEVEL SECURITY;

-- Публичное чтение профилей
CREATE POLICY "bot_users_public_read" ON bot_users
  FOR SELECT USING (true);

-- Upsert пользователей через Edge Function
CREATE POLICY "bot_users_upsert" ON bot_users
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "bot_users_update" ON bot_users
  FOR UPDATE
  USING (true)
  WITH CHECK (true);
