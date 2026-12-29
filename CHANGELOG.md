# Changelog

Все значимые изменения этого проекта будут документироваться в этом файле.

Формат основан на [Keep a Changelog](https://keepachangelog.com/ru-RU/1.1.0/),
проект следует [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Добавлено

- Интеграция с Supabase: инициативы, трекеры, TON-кошелёк
- Миграции БД: таблицы `initiatives`, `initiative_votes`, `initiative_comments`, `bot_users`
- Кросс-платформенный адаптер `platformBridge.ts` для Telegram и MAX
- Telegram Web App SDK + MAX SDK интеграция
- TON Connect для привязки кошельков
- Система аутентификации через Supabase Edge Functions
- GitHub Pages деплой через Actions
- Cloudflare Worker прокси для Supabase REST API
- **Стабилизация loadInitiatives** — useRef-паттерн для state-значений, requestInProgress guard, стабильная useCallback-identity
- **Увеличение лимита пагинации** — 20→10 элементов, соответствие PAGE_SIZE
- **LoadingScreen full height** — 100dvh вместо 100% для корректной работы на мобильных
- **Увеличение таймаутов** — proxy 15s→30s, auth 30s→60s, глобальный 120s→180s
- **Тёмная тема для пустых состояний** — фон `.board-state` и `.board-state--empty` в dark mode
- **UX долгой загрузки** — пульсирующий подзаголовок на LoadingScreen
- **Защита от дублирования IntersectionObserver** — проверка loadingMoreRef и requestInProgress в observer callback

### Исправлено

**Тёмная тема — глобальные fallback-цвета**
- Добавлены fallback-цвета для тёмной темы в `tokens.css`: `--tg-fallback-bg: #171b20`, `--tg-fallback-text: #f5f5f7`, `--tg-fallback-secondary-bg: #1e2228`, `--tg-fallback-section-bg: #1e2228`
- Добавлены fallback-стили через `@media (prefers-color-scheme: dark)` для MAX где `data-theme` не устанавливается
- Исправлена тёмная тема hero-секции: уменьшен белый градиент, добавлена тёмная тень

**Тёмная тема — страница профиля**
- Исправлены секции "Канал", "Пригласить друзей" — тёмно-серый фон `#1c1c1e`, белый текст `#f5f5f7`
- Исправлены ссылки "Условия использования", "Поддержка"
- Исправлены sheet overlay и terms-screen

**Тёмная тема — wizard создания инициативы**
- Фон оверлея: `#171b20`, карточки и инпуты: `#1c1c1e`, текст: `#f5f5f7`
- Исправлены все элементы: track cards, location/audience buttons, tags, input fields

**Тёмная тема — детальная страница инициативы**
- Фон: `#171b20`, текст заголовков и описания: `#f5f5f7`, комментарии: `#1c1c1e`
- Исправлены кнопки действий, аватары, composer комментариев

**Тёмная тема — вкладка "Идеи"**
- Исправлен чёрный текст на тёмном фоне для выбранной вкладки
- Исправлены цвета hint-элементов (серый `#8e8e93`)

**Android — ошибка авторизации**
- Увеличен `AUTH_TIMEOUT_MS` с 30с до 60с — Edge Function не успевала ответить на Android WebView
- Увеличен таймаут `proxyFetch` с 10с до 30с
- Улучшена обработка ошибок: отдельное сообщение для таймаута vs сетевых ошибок

**Платформа — Telegram theme params**
- Добавлен `section_bg_color` в `themeParams` — Telegram теперь передаёт цвет секций

**Главный экран**
- Упрощён hero: логотип с отступами 50% от ширины + надпись "Идеи 100-летия"

---

## 2026-12-27

### Исправлено

**13:19 — Деплой и окружение**
- Добавлен `.env.production` с URL прокси для корректной сборки Vite
- Исправлен деплой: `.env.production` копируется в `.env` перед сборкой
- Удалён `vercel.json` — проект деплоится на GitHub Pages, а не Vercel

**13:20 — Голосование и комментарии**
- Добавлены поля `votes_count` и `comments_count` в тип `Initiative`
- Кнопка голосования теперь показывает реальное число голосов вместо `▲ 0`
- Счётчик комментариев показывает реальное число вместо `💬 0`
- Исправлена функция `toggleVote`: использован `.maybeSingle()` вместо `.single()` для совместимости с прокси
- Добавлена обработка ошибок для insert/delete операций

**13:21 — Видимость комментариев**
- Добавлены CSS-стили для `.comment-card` — ранее комментарии были невидимы (сливались с фоном)
- Добавлены стили для заголовка, даты, текста и бейджа комментариев
- Исправлен цвет заголовка `.suggestion-card__title` — добавлен явный `color: var(--tg-fallback-text)`

**13:22 — Иконки голосования**
- Исправлены стили SVG-иконок: добавлены `display: inline-flex`, `color: var(--tg-fallback-hint)`
- Исправлено выравнивание иконок через `line-height: 0`
- Иконки теперь отображаются чётко

**13:23 — Голосование не работает**
- Исправлена ошибка haptic: MAX SDK не поддерживает `notificationOccurred`, заменён на `impactOccurred`
- Добавлено логирование в `handleVote` и `toggleVote` для отладки

**13:24 — Ошибка DELETE в прокси**
- Исправлен Cloudflare Worker прокси: обработка статусов 204 No Content
- Supabase возвращает 204 для DELETE — прокси теперь не пытается отправить тело ответа

**13:25 — TypeScript ошибки**
- Исправлены ошибки `No overload matches this call` в `clearInterval`
- Тип `intervalId` изменён с `Timeout | null` на `Timeout | undefined`
- Использован non-null assertion `intervalId!` внутри callback `setInterval`

**13:26 — Кнопка "Назад" в Telegram**
- Исправлена инициализация Telegram BackButton: проверка `backButton.exists` вместо `backButton.visible`
- Retry-механизм теперь ждёт появления объекта BackButton, затем вызывает `show()` и `onClick()`
- `getBackButton()` проверяет SDK напрямую, без кэшированной платформы

**13:27 — UI страницы инициативы**
- Исправлен цвет текста "Одобрена" — добавлен явный зелёный `#2e7d32`
- Исправлена кнопка голосования: синий фон `#0098ea` с белым текстом вместо прозрачного
- Добавлен hover-эффект для кнопки голосования

**13:28 — Ссылки на ботов**
- Telegram бот: `https://t.me/idea100app`
- Telegram Web App: `https://t.me/idea100appbot/new`
- MAX бот: `https://max.ru/id2703102708_4_bot`
- Обновлены `.env.example`, `config.ts`, `EntryScreen.tsx`, `ProfilePage.tsx`

---

## 2026-12-26

### Исправлено

**17:52 — Удаление debug-логов**
- Убраны отладочные логи из production-кода

**17:58 — Обработка null в инициативах**
- Исправлена обработка `null location_audience` в InitiativeDetail
- Исправлена обработка `null created_at` даты

**18:20 — Отладка загрузки**
- Добавлено логирование для отладки загрузки инициатив

---

## 2026-12-25

### Исправлено

**16:18 — Опредение платформы**
- Добавлена проверка `platform`/`version`/`deviceName` при поллинге SDK
- Улучшена логика определения платформы Telegram vs MAX vs Web

**16:24 — Отладочные логи**
- Добавлены логи для отладки определения платформы
- Исправлен URL CDN MAX SDK

**20:24 — Обработка голосов**
- Добавлен `useRef` для initiative — предотвращение stale closure в `handleVote`

---

## 2026-12-22

### Исправлено

**07:09 — Инициализация Supabase**
- Ленивая инициализация Supabase в `auth.ts` — устранена ошибка `supabaseUrl is required`

**07:44 — Аналитика TON Connect**
- Отключена аналитика TON Connect — убраны ошибки в консоли

**12:08 — Telegram WebApp SDK stub**
- Аддитивный паттерн патчинга — не перезаписывает `initData` от Telegram

**12:14 — TypeScript stub'ы**
- Перенесены WebApp SDK stub'и в TypeScript
- Загружаются ДО `detectPlatform`

**12:17 — Поллинг initData**
- Добавлен поллинг для ожидания загрузки initData
- Detection по объекту `WebApp`

**12:24 — HashRouter конфликт**
- Чтение `initData` из URL search params — конфликт с React Router HashRouter

**12:28 — Auth URL**
- Используется полный URL Supabase вместо относительного

**12:42 — Vercel Edge Function прокси**
- Добавлен прокси для обхода блокировок и rate limiting Supabase

**12:57 — GitHub Actions**
- Добавлена переменная `VITE_SUPABASE_PROXY_URL` в workflow

**13:36 — Edge Functions**
- Добавлена поддержка Edge Functions в прокси
- Улучшена обработка ошибок аутентификации

**13:39 — Environment secrets**
- Добавлен `environment` к build job для доступа к секретам

**13:42 — Debug шаг**
- Добавлена проверка env vars в CI

---

## 2026-12-21

### Исправлено

**17:00 — Интеграция kms-100-forum**
- Инициативы, трекеры, TON-кошелёк

**17:19 — pnpm в CI**
- Установлен pnpm до настройки Node.js для корректной работы кэша

**19:37 — TypeScript ошибки**
- Исправлено 11 ошибок TypeScript: неверные импорты, неиспользуемые переменные, несовместимость типов

**20:13 — Пустая страница**
- Ленивая инициализация Supabase
- Удалён отсутствующий `max-web-app.js`
- Добавлен favicon

**21:14 — Локальные файлы SDK**
- Перенесены `telegram-web-app.js` и `max-web-app.js` в локальные файлы
- Убраны внешние CDN

---

## 2026-12-16

### Добавлено

- Уведомления модераторов о новых постах
- Поиск и переводы карточек на английском и русском
- Гайд для новых пользователей
- Кэширование обсуждений и фидов
- Компактные комментарии и модерация
- Создание карточек рядом с поиском
- Локализация приветственного баннера, брендинг, профили, ссылки на группы
- Обновлён Telegram Serverless CLI до 0.3.0

---

## 2026-09-05

### Добавлено

- Initial commit — начальный проект
