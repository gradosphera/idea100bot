const tgBot = import.meta.env?.VITE_TG_BOT_USERNAME?.trim() || 'Idea100Bot'

export const appConfig = {
  tgBotUsername: tgBot,
  maxBotUsername: import.meta.env?.VITE_MAX_BOT_USERNAME?.trim() || 'Idea100Bot',
}

export const telegramLinks = {
  miniApp: `https://t.me/${tgBot}?startapp`,
  support: `https://t.me/${tgBot}`,
  group: `https://t.me/${tgBot}`,
}
