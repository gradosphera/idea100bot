import type { Comment } from '../../supabase/types'

export function CommentCard({
  comment,
}: {
  comment: Comment
  contentID?: string
  adminModeEnabled?: boolean
  own?: boolean
  onDelete?: () => void
}) {
  return (
    <div className="comment-card">
      <div className="comment-card__header">
        <span className="comment-card__author">
          {comment.author_id === 'system' ? 'Система' : 'Пользователь'}
        </span>
        <span className="comment-card__date">
          {new Intl.DateTimeFormat('ru-RU', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date(comment.created_at))}
        </span>
      </div>
      <p className="comment-card__body">{comment.body}</p>
      {comment.is_official && (
        <span className="comment-card__badge">Официальный комментарий</span>
      )}
    </div>
  )
}
