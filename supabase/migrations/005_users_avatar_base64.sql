-- Миграция 005: Base64 аватары в users
-- Хранение аватаров пользователей как base64 для кросс-платформенного отображения
-- photo_url удалён — используется только photo_base64

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS photo_base64 text;
