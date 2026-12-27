import { Avatar } from '../../components/Avatar'
import type { Comment } from '../../supabase/types'

export function CommentCard({
  comment,
  authorPhotoBase64,
}: {
  comment: Comment
  authorPhotoBase64?: string | null
  contentID?: string
  adminModeEnabled?: boolean
  own?: boolean
  onDelete?: () => void
}) {
  const authorName = comment.author?.first_name || 'Пользователь'
  const photoURL = comment.author?.photo_url ?? null
  const username = comment.author?.username ?? null

  return (
    <div className="comment-card">
      <div className="comment-card__header">
        <div className="comment-card__author-row">
          <Avatar
            name={authorName}
            className="comment-card__avatar"
            path={username ? `/avatars/${username}` : undefined}
            photoURL={photoURL ?? undefined}
            photoBase64={authorPhotoBase64 ?? undefined}
          />
          <span className="comment-card__author">
            {authorName}
          </span>
        </div>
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
