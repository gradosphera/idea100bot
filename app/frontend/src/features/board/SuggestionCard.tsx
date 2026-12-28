import { memo } from 'react'
import type { Initiative } from '../../supabase/initiatives'
import { getTrackLabel, getTrackIcon, getTrackColor } from '../../config/tracks'
import { TelegramIcon } from '../../components/TelegramIcon'

export const SuggestionCard = memo(function SuggestionCard({
  initiative,
  onOpen,
  highlighted,
}: {
  initiative: Initiative
  onOpen: (item: Initiative) => void
  highlighted?: boolean
}) {
  const date = new Intl.DateTimeFormat('ru-RU', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(initiative.created_at))

  const trackColor = getTrackColor(initiative.track)
  const trackIcon = getTrackIcon(initiative.track)
  const trackLabel = getTrackLabel(initiative.track)

  // Parse location_audience
  const parts = initiative.location_audience.split(' — ')
  const location = parts[0] || ''

  // Author display
  const authorName = initiative.author_name
    ? initiative.author_name.split(' ').map((n) => n[0]?.toUpperCase() || '').join('')
    : ''

  // Use real counts from database (updated via triggers)
  const comments = initiative.comments_count ?? 0

  // Truncate title to 2 lines
  const titleText = initiative.title
  const truncatedTitle = titleText.length > 80
    ? titleText.slice(0, 80) + '…'
    : titleText

  // Truncate excerpt to 1 line
  const excerpt = initiative.expected_result || location
  const truncatedExcerpt = excerpt.length > 100
    ? excerpt.slice(0, 100) + '…'
    : excerpt

  return (
    <button
      className={`suggestion-card${highlighted ? ' suggestion-card--highlighted' : ''}`}
      type="button"
      onClick={() => onOpen(initiative)}
      aria-label={titleText}
      style={highlighted ? { animation: 'highlightPulse 2s ease-out' } : undefined}
    >
      {/* Mark badge */}
      <span
        className="suggestion-card__mark"
        aria-hidden="true"
        style={{ backgroundColor: trackColor }}
      >
        {trackIcon}
      </span>

      {/* Moderator status badge */}
      {initiative.moderator_status === 'pending' && (
        <span className="suggestion-card__mod-badge" style={{ backgroundColor: '#fff3e0', color: '#e65100' }}>
          ⏳ На модерации
        </span>
      )}
      {initiative.moderator_status === 'rejected' && (
        <span className="suggestion-card__mod-badge" style={{ backgroundColor: '#ffebee', color: '#c62828' }}>
          ❌ Отклонена
        </span>
      )}

      {/* Content */}
      <span className="suggestion-card__content">
        {/* Title with track badge */}
        <span className="suggestion-card__header">
          <strong className="suggestion-card__title" title={titleText}>
            {truncatedTitle}
          </strong>
          <span
            className="suggestion-card__track-badge"
            style={{ backgroundColor: trackColor + '20', color: trackColor }}
          >
            {trackLabel}
          </span>
        </span>

        {/* Excerpt */}
        <span className="suggestion-card__excerpt" title={excerpt}>
          {truncatedExcerpt}
        </span>

        {/* Footer: author + date, stats */}
        <span className="suggestion-card__footer">
          <span className="suggestion-card__meta">
            {authorName && (
              <span className="suggestion-card__author">{authorName}</span>
            )}
            <span className="suggestion-card__date">{date}</span>
          </span>
          <span className="suggestion-card__stats">
            <span className="suggestion-card__stat">
              <TelegramIcon name="thumb-up" />
              <span>{initiative.upvotes_count ?? 0}</span>
            </span>
            <span className="suggestion-card__stat">
              <TelegramIcon name="thumb-down" />
              <span>{initiative.downvotes_count ?? 0}</span>
            </span>
            <span className="suggestion-card__stat">
              <TelegramIcon name="reply" />
              <span>{comments}</span>
            </span>
          </span>
        </span>
      </span>
    </button>
  )
})
