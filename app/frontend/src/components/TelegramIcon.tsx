import { memo } from 'react'

// ============================================
// TelegramIcon — SVG icon registry
// Uses ?raw imports for crisp rendering
// ============================================

import commentReply from '../assets/telegram-icons/comment-reply.svg?raw'
import reply from '../assets/telegram-icons/reply.svg?raw'
import thumbDown from '../assets/telegram-icons/thumb-down.svg?raw'
import thumbUp from '../assets/telegram-icons/thumb-up.svg?raw'

// Search icon — inline but properly structured
const svgSearch = `<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`

// Chevron — inline, properly structured
const svgChevron = `<svg width="100%" height="100%" viewBox="0 0 12 8" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 1.5L6 6.5L11 1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

// Close — inline, properly structured
const svgClose = `<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`

// Create — inline, properly structured
const svgCreate = `<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 5v14m-7-7h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`

function normalizeInlineSVG(svg: string): string {
  return svg
    .replace('preserveAspectRatio="none"', 'preserveAspectRatio="xMidYMid meet"')
    .replace(' overflow="visible"', '')
    .replace(' style="display: block;"', '')
    .replace(/ width="[0-9]+"/, ' width="100%"')
    .replace(/ height="[0-9]+"/, ' height="100%"')
}

type IconName = 'thumb-up' | 'thumb-down' | 'reply' | 'comment-reply' | 'search' | 'chevron' | 'close' | 'create'

interface TelegramIconProps {
  name: IconName
  className?: string
}

export const TelegramIcon = memo(function TelegramIcon({
  name,
  className,
}: TelegramIconProps) {
  const svgMap: Record<IconName, string> = {
    'thumb-up': normalizeInlineSVG(thumbUp),
    'thumb-down': normalizeInlineSVG(thumbDown),
    'reply': normalizeInlineSVG(reply),
    'comment-reply': normalizeInlineSVG(commentReply),
    'search': svgSearch,
    'chevron': svgChevron,
    'close': svgClose,
    'create': svgCreate,
  }

  const svg = svgMap[name]
  if (!svg) return null

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: svg }}
      style={{ display: 'inline-flex', alignItems: 'center' }}
    />
  )
})
