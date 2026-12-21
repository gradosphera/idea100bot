<p align="center">
  <img src=".github/mtonga-banner.png" alt="Идеи 100-летия — Градосфера" width="100%">
</p>

<p align="center">
  <strong>Платформа для идей и предложений по развитию сообщества.</strong><br>
  Публикуйте предложения, сообщайте о проблемах, голосуйте и обсуждайте — в Telegram и MAX.<br>
  С поддержкой TON Connect для вознаграждений токенами «Благо».
</p>

<p align="center">
  <a href="https://gradosphera.github.io/idea100bot"><strong>Открыть приложение</strong></a>
</p>

## Возможности

- Публикация предложений и сообщений об ошибках.
- Поиск и фильтрация идей, голосование и обсуждение.
- Одновременная работа в **Telegram Mini Apps** и мессенджере **MAX**.
- **TON Connect** — привязка кошелька для получения вознаграждений в токенах «Благо» (BLG).
- Только **русский язык** интерфейса и контента.
- Статический деплой на **GitHub Pages**.

## Стек технологий

| Компонент | Технология |
| --- | --- |
| Фронтенд | React 19, TypeScript, Vite 6 |
| База данных | Supabase (PostgreSQL) |
| Авторизация | Supabase Edge Functions (HMAC-SHA256) |
| UI | @maxhub/max-ui |
| Кошелёк | @tonconnect/ui-react |
| Деплой | GitHub Pages |

## Настройка

### 1. Supabase

1. Создайте проект на [supabase.com](https://supabase.com).
2. Выполните SQL-миграцию `supabase/migrations/001_init.sql` в SQL Editor.
3. Разверните Edge Functions:
   ```bash
   supabase functions deploy auth-miniapp
   supabase functions deploy notify-user
   ```
4. Настройте переменные окружения для Edge Functions:
   - `TELEGRAM_BOT_TOKEN` — токен вашего Telegram бота
   - `MAX_BOT_TOKEN` — токен вашего MAX бота
   - `SUPABASE_URL` — URL вашего Supabase проекта
   - `SUPABASE_SERVICE_ROLE_KEY` — service role key
   - `ADMIN_IDS` — список ID админов через запятую

### 2. Фронтенд

1. Скопируйте `.env.example` в `.env.local`:
   ```sh
   cp app/frontend/.env.example app/frontend/.env.local
   ```
2. Заполните переменные:
   - `VITE_SUPABASE_URL` — URL Supabase проекта
   - `VITE_SUPABASE_ANON_KEY` — anon key Supabase
   - `VITE_TG_BOT_USERNAME` — имя Telegram бота
   - `VITE_MAX_BOT_USERNAME` — имя MAX бота

### 3. Установка зависимостей

```sh
pnpm install
cd app/frontend && pnpm install --frozen-lockfile
```

### 4. Локальная разработка

```sh
cd app/frontend && pnpm dev
```

## Деплой на GitHub Pages

1. Перейдите в **Settings → Pages** в репозитории.
2. Выберите источник: **GitHub Actions**.
3. Workflow автоматически запускается при push в `main`.
4. Переменные окружения настройте в **Settings → Secrets and variables → Actions**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_TG_BOT_USERNAME`
   - `VITE_MAX_BOT_USERNAME`

## TON Connect и токены «Благо»

Для начисления токенов «Благо» (BLG):

1. Пользователь подключает TON-кошелёк через меню профиля.
2. Адрес кошелька сохраняется в Supabase (`users.ton_wallet_address`).
3. Администраторы могут получить список адресов через SQL-запрос:
   ```sql
   SELECT first_name, ton_wallet_address, wallet_linked_at
   FROM users
   WHERE ton_wallet_address IS NOT NULL
   ORDER BY wallet_linked_at DESC;
   ```

## Лицензия

[MIT](LICENSE)
