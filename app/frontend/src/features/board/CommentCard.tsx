import { Avatar } from '../../components/Avatar'
import { TelegramIcon } from '../../components/TelegramIcon'
import type { Comment } from '../../supabase/types'

export interface ReplyToInfo {
  id: string
  author_name: string
  body: string
}

export function CommentCard({
  comment,
  authorPhotoBase64,
  replyTo,
  onReply,
}: {
  comment: Comment
  authorPhotoBase64?: string | null
  replyTo?: ReplyToInfo | null
  onReply?: () => void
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
        <div className="comment-card__header-right">
          <span className="comment-card__date">
            {new Intl.DateTimeFormat('ru-RU', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(comment.created_at))}
          </span>
          {onReply && (
            <button
              type="button"
              className="comment-card__reply-btn"
              aria-label="Ответить"
              onClick={onReply}
            >
              <TelegramIcon name="comment-reply" />
            </button>
          )}
        </div>
      </div>
      <div className="comment-card__content">
        {replyTo && (
          <div className="comment-card__quote">
            <strong>{replyTo.author_name}</strong>
            <span>{replyTo.body}</span>
          </div>
        )}
        <p className="comment-card__body">{comment.body}</p>
        {comment.is_official && (
          <span className="comment-card__badge">Официальный комментарий</span>
        )}
      </div>
    </div>
  )
}
