import { memo } from 'react'

// ============================================
// TelegramIcon — SVG icon registry
// ============================================

const svgThumbUp = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6.5 1v3.5l-2.12 2.12A1 1 0 0 0 5 7.5H10v5.5a1 1 0 0 0 1.71.71l3.5-3.5a1 1 0 0 0 0-1.42l-3.5-3.5A1 1 0 0 0 10 5V1H6.5z" fill="currentColor"/></svg>`

const svgReply = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 3v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7.586l-4.293-4.293a1 1 0 0 0-1.414 0L3.586 5.293A1 1 0 0 1 2.586 5H2V3H1zm1 1.414V6h.586a1 1 0 0 1 .707.293l4.293 4.293a1 1 0 0 0 1.414 0L11 9.414V11H2a1 1 0 0 1-1-1V4.414z" fill="currentColor"/></svg>`

const svgSearch = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12.5 11a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0zm5.707 3.293-3.75-3.75a7 7 0 1 0-1.06 1.06l3.75 3.75a.75.75 0 1 0 1.06-1.06z" fill="currentColor"/></svg>`

const svgChevron = `<svg width="12" height="8" viewBox="0 0 12 8" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 1.5L6 6.5L11 1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

const svgClose = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4.243 11.757 11.757 4.243 12.757 5.243 5.243 12.757 4.243 11.757ZM4.243 4.243 5.243 3.243 12.757 10.757 11.757 11.757 4.243 4.243Z" fill="currentColor"/></svg>`

const svgCreate = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 5v14m-7-7h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`

type IconName = 'thumb-up' | 'reply' | 'search' | 'chevron' | 'close' | 'create'

interface TelegramIconProps {
  name: IconName
  size?: number
  className?: string
}

export const TelegramIcon = memo(function TelegramIcon({
  name,
  className,
}: TelegramIconProps) {
  const svgMap: Record<IconName, string> = {
    'thumb-up': svgThumbUp,
    'reply': svgReply,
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
