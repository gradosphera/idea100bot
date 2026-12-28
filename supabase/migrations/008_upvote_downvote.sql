-- Миграция 008: Поддержка upvote/downvote (как в Telegram)
-- Добавляем vote_value, upvotes_count и downvotes_count
-- votes_count = net score (сумма всех голосов: +1 за up, -1 за down)
-- upvotes_count = количество upvotes
-- downvotes_count = количество downvotes

-- 1. Добавляем колонку значения голоса в initiative_votes
ALTER TABLE initiative_votes ADD COLUMN IF NOT EXISTS vote_value int NOT NULL DEFAULT 1 CHECK (vote_value IN (1, -1));

-- 2. Добавляем колонки upvotes_count и downvotes_count в initiatives
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS upvotes_count int NOT NULL DEFAULT 0;
ALTER TABLE initiatives ADD COLUMN IF NOT EXISTS downvotes_count int NOT NULL DEFAULT 0;

-- 3. Индексы
CREATE INDEX IF NOT EXISTS idx_initiative_votes_value ON initiative_votes(vote_value);
CREATE INDEX IF NOT EXISTS idx_initiatives_upvotes_count ON initiatives(upvotes_count);
CREATE INDEX IF NOT EXISTS idx_initiatives_downvotes_count ON initiatives(downvotes_count);

-- 4. Функция пересчёта net score (votes_count = сумма всех vote_value)
CREATE OR REPLACE FUNCTION recalculate_initiative_votes_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Новый голос: добавляем vote_value (+1 или -1) к net score
    UPDATE initiatives SET votes_count = votes_count + NEW.vote_value WHERE id = NEW.initiative_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    -- Удаление голоса: вычитаем vote_value из net score (может быть отрицательным)
    UPDATE initiatives SET votes_count = votes_count - OLD.vote_value WHERE id = OLD.initiative_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 5. Функция пересчёта upvotes_count (количество голосов +1)
CREATE OR REPLACE FUNCTION recalculate_initiative_upvotes_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE initiatives SET upvotes_count = upvotes_count + CASE WHEN NEW.vote_value = 1 THEN 1 ELSE 0 END WHERE id = NEW.initiative_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE initiatives SET upvotes_count = GREATEST(upvotes_count - CASE WHEN OLD.vote_value = 1 THEN 1 ELSE 0 END, 0) WHERE id = OLD.initiative_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 6. Функция пересчёта downvotes_count (количество голосов -1)
CREATE OR REPLACE FUNCTION recalculate_initiative_downvotes_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE initiatives SET downvotes_count = downvotes_count + CASE WHEN NEW.vote_value = -1 THEN 1 ELSE 0 END WHERE id = NEW.initiative_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE initiatives SET downvotes_count = GREATEST(downvotes_count - CASE WHEN OLD.vote_value = -1 THEN 1 ELSE 0 END, 0) WHERE id = OLD.initiative_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 7. Пересоздаём триггеры
DROP TRIGGER IF EXISTS trigger_recalculate_initiative_votes_count ON initiative_votes;
DROP TRIGGER IF EXISTS trigger_recalculate_initiative_upvotes_count ON initiative_votes;
DROP TRIGGER IF EXISTS trigger_recalculate_initiative_downvotes_count ON initiative_votes;

CREATE TRIGGER trigger_recalculate_initiative_votes_count
  AFTER INSERT OR DELETE ON initiative_votes
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_votes_count();

CREATE TRIGGER trigger_recalculate_initiative_upvotes_count
  AFTER INSERT OR DELETE ON initiative_votes
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_upvotes_count();

CREATE TRIGGER trigger_recalculate_initiative_downvotes_count
  AFTER INSERT OR DELETE ON initiative_votes
  FOR EACH ROW EXECUTE FUNCTION recalculate_initiative_downvotes_count();

-- 8. Миграция существующих голосов в vote_value = 1
UPDATE initiative_votes SET vote_value = 1 WHERE vote_value = 0;

-- 9. Принудительный пересчёт всех счётчиков
-- votes_count = net score (сумма всех vote_value)
UPDATE initiatives SET votes_count = (
  SELECT COALESCE(SUM(vote_value), 0) FROM initiative_votes WHERE initiative_id = initiatives.id
);

-- upvotes_count = количество upvotes
UPDATE initiatives SET upvotes_count = (
  SELECT COUNT(*) FROM initiative_votes WHERE initiative_id = initiatives.id AND vote_value = 1
);

-- downvotes_count = количество downvotes
UPDATE initiatives SET downvotes_count = (
  SELECT COUNT(*) FROM initiative_votes WHERE initiative_id = initiatives.id AND vote_value = -1
);
