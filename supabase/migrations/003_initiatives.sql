-- Миграция 003: Создание таблицы initiatives
-- Идеи 100-летия — Градосфера

-- ============================================
-- Таблица инициатив
-- ============================================

CREATE TABLE IF NOT EXISTS initiatives (
  id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  external_uid text NOT NULL DEFAULT gen_random_uuid(),
  stage text NOT NULL CHECK (stage IN ('pre_forum', 'forum_offline', 'post_forum')),
  track text NOT NULL CHECK (track IN ('routes', 'blagoustroystvo', 'events', 'infopolicy')),
  title text NOT NULL,
  location_audience text NOT NULL,
  expected_result text,
  target_quarter_start int,
  target_quarter_end int,
  moderator_status text NOT NULL DEFAULT 'pending' CHECK (moderator_status IN ('pending', 'approved', 'rejected')),
  ton_wallet text,
  reward_status text NOT NULL DEFAULT 'none' CHECK (reward_status IN ('none', 'eligible', 'sent')),
  platform text NOT NULL DEFAULT 'web',
  author_name text,
  user_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Индексы
CREATE INDEX IF NOT EXISTS idx_initiatives_track ON initiatives(track);
CREATE INDEX IF NOT EXISTS idx_initiatives_stage ON initiatives(stage);
CREATE INDEX IF NOT EXISTS idx_initiatives_moderator_status ON initiatives(moderator_status);
CREATE INDEX IF NOT EXISTS idx_initiatives_created_at ON initiatives(created_at DESC);

-- ============================================
-- Row Level Security (RLS)
-- ============================================

ALTER TABLE initiatives ENABLE ROW LEVEL SECURITY;

-- Публичное чтение (не отклонённые инициативы)
CREATE POLICY "initiatives_public_read" ON initiatives
  FOR SELECT
  USING (moderator_status != 'rejected');

-- Вставка инициатив
CREATE POLICY "initiatives_insert" ON initiatives
  FOR INSERT
  WITH CHECK (true);

-- Обновление инициатив (модерация, статусы)
CREATE POLICY "initiatives_update" ON initiatives
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Удаление инициатив
CREATE POLICY "initiatives_delete" ON initiatives
  FOR DELETE
  USING (true);
