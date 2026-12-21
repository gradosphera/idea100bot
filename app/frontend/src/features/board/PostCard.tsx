import { memo } from 'react'
import type { Post } from '../../supabase/types'

export const PostCard = memo(function PostCard({
  post,
  onOpen,
}: {
  post: Post
  onOpen: (item: Post) => void
}) {
  const date = new Intl.DateTimeFormat('ru-RU', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(post.created_at))

  const typeLabel = post.type === 'suggestion' ? 'Предложение' : 'Баг'
  const statusLabel: Record<string, string> = {
    open: 'Открыт',
    in_progress: 'В работе',
    done: 'Завершён',
    declined: 'Отклонён',
  }

  return (
    <button
      className="post-card"
      type="button"
      onClick={() => onOpen(post)}
    >
      <span
        className={`post-card__mark post-card__mark--${post.type}`}
        aria-hidden="true"
      >
        {post.type === 'suggestion' ? '💡' : '🐛'}
      </span>
      <span className="post-card__content">
        <strong className="post-card__title">{post.title}</strong>
        <span className="post-card__excerpt">
          {post.description.slice(0, 120)}...
        </span>
        <span className="post-card__footer">
          <span className="post-card__context">
            <span className="post-card__type">{typeLabel}</span>
            <span className="post-card__status">{statusLabel[post.status] || post.status}</span>
            <span className="post-card__date">{date}</span>
          </span>
          <span className="post-card__stats">
            <span title="Голоса">▲ {post.votes_count}</span>
            <span title="Комментарии">💬 {post.comments_count}</span>
          </span>
        </span>
      </span>
    </button>
  )
})
