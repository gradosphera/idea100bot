const tgBot = import.meta.env?.VITE_TG_BOT_USERNAME?.trim() || 'idea100app'

export const appConfig = {
  tgBotUsername: tgBot,
  maxBotUsername: import.meta.env?.VITE_MAX_BOT_USERNAME?.trim() || 'id2703102708_4_bot',
}

export const telegramLinks = {
  miniApp: `https://t.me/${tgBot}?startapp`,
  support: `https://t.me/${tgBot}`,
  group: `https://t.me/${tgBot}`,
}

export const maxLinks = {
  bot: `https://max.ru/id2703102708_4_bot`,
}
