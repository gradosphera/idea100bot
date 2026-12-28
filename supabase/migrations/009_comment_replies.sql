-- Миграция 009: Поддержка ответов на комментарии (reply)
-- Добавляем reply_to_comment_id для само-ссылающихся комментариев

-- 1. Добавляем колонку родительского комментария
ALTER TABLE initiative_comments
  ADD COLUMN IF NOT EXISTS reply_to_comment_id uuid REFERENCES initiative_comments(id) ON DELETE SET NULL;

-- 2. Индекс для быстрого поиска ответов
CREATE INDEX IF NOT EXISTS idx_initiative_comments_reply_to ON initiative_comments(reply_to_comment_id);
