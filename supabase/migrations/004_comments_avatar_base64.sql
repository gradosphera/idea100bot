-- Миграция 004: Base64 аватары в комментариях
-- Хранение аватаров пользователей как base64 для кросс-платформенного отображения

ALTER TABLE initiative_comments
  ADD COLUMN IF NOT EXISTS author_photo_base64 text;
