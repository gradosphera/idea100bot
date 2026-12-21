-- Миграция 001: Инициализация базы данных
-- Идеи 100-летия — Градосфера

-- Таблица пользователей
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform IN ('telegram', 'max')),
  external_id text NOT NULL,
  username text,
  first_name text,
  last_name text,
  photo_url text,
  ton_wallet_address text,
  ton_wallet_raw text,
  wallet_linked_at timestamptz,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_platform_external_id ON users (platform, external_id);

-- Таблица постов (предложений и багов)
CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('suggestion', 'bug')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done', 'declined')),
  title text NOT NULL,
  description text NOT NULL,
  votes_count int NOT NULL DEFAULT 0,
  comments_count int NOT NULL DEFAULT 0,
  blago_reward_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_posts_status ON posts (status);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author_id ON posts (author_id);

-- Таблица голосов
CREATE TABLE IF NOT EXISTS votes (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

-- Триггер пересчёта голосов
CREATE OR REPLACE FUNCTION recalculate_votes_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE posts SET votes_count = votes_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE posts SET votes_count = GREATEST(votes_count - 1, 0) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_recalculate_votes_count
  AFTER INSERT OR DELETE ON votes
  FOR EACH ROW EXECUTE FUNCTION recalculate_votes_count();

-- Таблица комментариев
CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  is_official boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_comments_post_id ON comments (post_id);
CREATE INDEX IF NOT EXISTS idx_comments_created_at ON comments (created_at DESC);

-- Триггер пересчёта комментариев
CREATE OR REPLACE FUNCTION recalculate_comments_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE posts SET comments_count = GREATEST(comments_count - 1, 0) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_recalculate_comments_count
  AFTER INSERT OR DELETE ON comments
  FOR EACH ROW EXECUTE FUNCTION recalculate_comments_count();

-- ============================================
-- Row Level Security (RLS)
-- ============================================

-- Включаем RLS для всех таблиц
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

-- Чтение постов и комментариев — публично
CREATE POLICY "posts_public_read" ON posts FOR SELECT USING (true);
CREATE POLICY "comments_public_read" ON comments FOR SELECT USING (true);

-- Чтение публичных полей пользователей — публично
CREATE POLICY "users_public_read" ON users
  FOR SELECT
  USING (true);

-- Создание постов — только авторизованным
CREATE POLICY "posts_insert_auth" ON posts
  FOR INSERT
  WITH CHECK (auth.uid() = author_id);

-- Обновление постов — только автор или админ
CREATE POLICY "posts_update_auth_or_admin" ON posts
  FOR UPDATE
  USING (
    auth.uid() = author_id
    OR EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- Удаление постов — только админ
CREATE POLICY "posts_delete_admin" ON posts
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- Голосование — только авторизованным
CREATE POLICY "votes_insert_auth" ON votes
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "votes_delete_auth" ON votes
  FOR DELETE
  USING (auth.uid() = user_id);

-- Создание комментариев — только авторизованным
CREATE POLICY "comments_insert_auth" ON comments
  FOR INSERT
  WITH CHECK (auth.uid() = author_id);

-- Удаление комментариев — только автор или админ
CREATE POLICY "comments_delete_auth_or_admin" ON comments
  FOR DELETE
  USING (
    auth.uid() = author_id
    OR EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- Обновление кошелька — только сам пользователь
CREATE POLICY "users_update_wallet" ON users
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Обновление статуса поста и blago_reward_sent — только админ
CREATE POLICY "posts_update_admin" ON posts
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- Официальные комментарии — только админ
CREATE POLICY "comments_insert_admin" ON comments
  FOR INSERT
  WITH CHECK (
    auth.uid() = author_id
    AND EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );
