-- Сбросить старые аватары, чтобы они были обновлены при следующем входе
-- auth-miniapp будет заново скачивать и сохранять реальные фото в новом формате

UPDATE users SET photo_base64 = NULL WHERE photo_base64 IS NOT NULL;
