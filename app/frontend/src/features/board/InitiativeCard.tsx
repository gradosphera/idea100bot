import { memo } from 'react'
import type { Initiative } from '../../supabase/initiatives'
import { getTrackLabel, getTrackIcon, getTrackColor } from '../../config/tracks'
import { TelegramIcon } from '../../components/TelegramIcon'

export const InitiativeCard = memo(function InitiativeCard({
  initiative,
  onOpen,
}: {
  initiative: Initiative
  onOpen: (item: Initiative) => void
}) {
  const date = new Intl.DateTimeFormat('ru-RU', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(initiative.created_at))

  const trackLabel = getTrackLabel(initiative.track)
  const trackIcon = getTrackIcon(initiative.track)
  const trackColor = getTrackColor(initiative.track)

  // Определяем бейдж источника
  const sourceBadge: Record<string, string> = {
    web: '🌐 Сайт',
    telegram: '✈️ Telegram',
    max: '💜 MAX',
  }

  // Парсим локацию и аудиторию из location_audience
  const parts = initiative.location_audience.split(' — ')
  const location = parts[0] || ''
  const audience = parts[1] || null

  // Реальные счётчики из базы
  const comments = initiative.comments_count ?? 0

  return (
    <button
      className="initiative-card"
      type="button"
      onClick={() => onOpen(initiative)}
    >
      <span
        className="initiative-card__mark"
        aria-hidden="true"
        style={{ backgroundColor: trackColor }}
      >
        {trackIcon}
      </span>
      <span className="initiative-card__content">
        <span className="initiative-card__header">
          <strong className="initiative-card__title">{initiative.title}</strong>
          <span
            className="initiative-card__track-badge"
            style={{ backgroundColor: trackColor + '20', color: trackColor }}
          >
            {trackLabel}
          </span>
        </span>

        <span className="initiative-card__excerpt">
          {initiative.expected_result
            ? initiative.expected_result.slice(0, 120)
            : location}
          {initiative.expected_result && initiative.expected_result.length > 120 ? '...' : ''}
        </span>

        <span className="initiative-card__footer">
          <span className="initiative-card__context">
            {location && <span className="initiative-card__location">{location}</span>}
            {audience && <span className="initiative-card__audience">{audience}</span>}
            <span className="initiative-card__date">{date}</span>
          </span>
          <span className="initiative-card__stats">
            <span title="За">
              <TelegramIcon name="thumb-up" /> {initiative.upvotes_count ?? 0}
            </span>
            <span title="Против">
              <TelegramIcon name="thumb-down" /> {initiative.downvotes_count ?? 0}
            </span>
            <span title="Комментарии">
              <TelegramIcon name="reply" /> {comments}
            </span>
          </span>
        </span>

        <span className="initiative-card__source">
          {sourceBadge[initiative.platform] || '🌐 Сайт'}
        </span>
      </span>
    </button>
  )
})
