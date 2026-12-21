# Вклад в проект

## Как внести изменения

Пожалуйста, [откройте issue](https://github.com/gradosphera/idea100bot/issues/new) перед созданием pull request, чтобы обсудить proposed изменения.

## Локальная разработка

```sh
# Установка зависимостей
pnpm install
cd app/frontend && pnpm install --frozen-lockfile

# Запуск dev-сервера
cd app/frontend && pnpm dev

# Сборка
cd app/frontend && pnpm build

# Проверка типов
cd app/frontend && npx tsc --noEmit

# Запуск тестов
cd app/frontend && pnpm test
```

## Структура проекта

- `app/frontend/` — React приложение (фронтенд)
- `supabase/` — SQL-миграции и Edge Functions
- `.github/workflows/` — CI/CD для GitHub Pages

## Стиль кода

Проект использует **ESLint** и **Prettier**. Перед коммитом убедитесь, что код отформатирован:

```sh
pnpm format
```

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
