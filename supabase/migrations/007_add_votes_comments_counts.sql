-- Миграция 007: гарантированное добавление votes_count и comments_count
-- Для случаев когда миграция 002 не применилась

-- Добавляем колонки если не существуют
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS votes_count int NOT NULL DEFAULT 0;
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS comments_count int NOT NULL DEFAULT 0;

-- Создаём индексы если не существуют
CREATE INDEX IF NOT EXISTS idx_initiatives_votes_count ON initiatives(votes_count DESC);
CREATE INDEX IF NOT EXISTS idx_initiatives_comments_count ON initiatives(comments_count DESC);
CREATE INDEX IF NOT EXISTS idx_initiatives_created_at ON initiatives(created_at DESC);

-- Функция пересчёта голосов
CREATE OR REPLACE FUNCTION recalculate_initiative_votes_count() RETURNS TRIGGER AS $$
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

-- Удаляем старый триггер если существует
DROP TRIGGER IF EXISTS trigger_recalculate_initiative_votes_count ON initiative_votes;

-- Создаём триггер пересчёта голосов
CREATE TRIGGER trigger_recalculate_initiative_votes_count
  AFTER INSERT OR DELETE ON initiative_votes
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_votes_count();

-- Функция пересчёта комментариев
CREATE OR REPLACE FUNCTION recalculate_initiative_comments_count() RETURNS TRIGGER AS $$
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

-- Удаляем старый триггер если существует
DROP TRIGGER IF EXISTS trigger_recalculate_initiative_comments_count ON initiative_comments;

-- Создаём триггер пересчёта комментариев
CREATE TRIGGER trigger_recalculate_initiative_comments_count
  AFTER INSERT OR DELETE ON initiative_comments
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_comments_count();

-- Принудительно пересчитываем счётчики для всех инициатив
UPDATE initiatives SET votes_count = (
  SELECT COUNT(*) FROM initiative_votes WHERE initiative_id = initiatives.id
);

UPDATE initiatives SET comments_count = (
  SELECT COUNT(*) FROM initiative_comments WHERE initiative_id = initiatives.id
);
