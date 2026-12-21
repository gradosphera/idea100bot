import { openExternalLink, sharePost } from '../../platform/platformBridge'

export const INVITE_SHARE_MESSAGE = 'Присоединяйтесь к Градосфере!'

export function miniAppInviteDeepLink(miniAppURL: string): string | null {
  let target: URL
  try {
    target = new URL(miniAppURL)
  } catch {
    return null
  }
  if (target.protocol !== 'https:') return null
  target.search = '?startapp'
  return target.toString()
}

export function inviteShareFallbackURL(miniAppURL: string): string | null {
  const deepLink = miniAppInviteDeepLink(miniAppURL)
  if (!deepLink) return null
  const target = new URL('https://t.me/share/url')
  target.searchParams.set('url', deepLink)
  target.searchParams.set('text', INVITE_SHARE_MESSAGE)
  return target.toString()
}

function openFallback(miniAppURL: string): void {
  const url = inviteShareFallbackURL(miniAppURL)
  if (url) {
    openExternalLink(url)
  }
}

export function shareInvite(miniAppURL: string): void {
  const deepLink = miniAppInviteDeepLink(miniAppURL)
  if (deepLink) {
    sharePost(INVITE_SHARE_MESSAGE, deepLink)
  } else {
    openFallback(miniAppURL)
  }
}
