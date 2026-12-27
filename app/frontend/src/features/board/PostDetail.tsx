import { useCallback, useEffect, useState } from 'react'
import { getPost, type Post, type Comment } from '../../supabase/content'
import type { AuthResponse } from '../../supabase/types'
import { haptic, backButton, sharePost } from '../../platform/platformBridge'
import { CommentCard } from './CommentCard'
import { CommentComposer } from './CommentComposer'

export function PostDetail({
  postId,
  miniAppURL,
  user,
  adminModeEnabled,
  onClose,
}: {
  postId: string
  miniAppURL: string
  user: AuthResponse
  adminModeEnabled: boolean
  onClose: () => void
}) {
  const [post, setPost] = useState<Post | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadPost = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const result = await getPost(postId)
      setPost(result.post)
      setComments(result.comments)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
    }
  }, [postId])

  useEffect(() => {
    loadPost()
  }, [loadPost])

  useEffect(() => {
    document.documentElement.classList.add('modal-open')
    let intervalId: ReturnType<typeof setInterval> | null = null
    let attempts = 0
    const maxAttempts = 30 // 3 секунды максимум

    const setupBackButton = () => {
      try {
        backButton.show()
        backButton.onClick(onClose)
        return true
      } catch {
        return false
      }
    }

    // Telegram BackButton инициализируется асинхронно — проверяем visible
    if (!backButton.visible) {
      intervalId = setInterval(() => {
        attempts++
        if (backButton.visible && setupBackButton()) {
          clearInterval(intervalId)
          intervalId = null
        } else if (attempts >= maxAttempts) {
          if (setupBackButton()) {
            clearInterval(intervalId)
            intervalId = null
          } else {
            clearInterval(intervalId)
            intervalId = null
          }
        }
      }, 100)
    } else {
      setupBackButton()
    }

    return () => {
      document.documentElement.classList.remove('modal-open')
      if (intervalId) {
        clearInterval(intervalId)
        intervalId = null
      }
      try {
        backButton.offClick(onClose)
        backButton.hide()
      } catch {
        // BackButton not supported
      }
    }
  }, [onClose])

  const handleShare = useCallback(() => {
    if (!post) return
    const link = `${miniAppURL}#/post/${post.id}`
    sharePost(post.title, link)
    haptic.notification('success')
  }, [post, miniAppURL])

  const handleCopyLink = useCallback(async () => {
    if (!post) return
    const link = `${miniAppURL}#/post/${post.id}`
    try {
      await navigator.clipboard.writeText(link)
      haptic.notification('success')
    } catch {
      haptic.notification('error')
    }
  }, [post])

  const statusLabels: Record<string, string> = {
    open: 'Открыт',
    in_progress: 'В работе',
    done: 'Завершён',
    declined: 'Отклонён',
  }

  if (error) {
    return (
      <div className="post-detail">
        <div className="post-detail__scroll">
          <div className="board-state">
            <p>{error}</p>
            <button type="button" onClick={loadPost}>
              Повторить
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (loading || !post) {
    return (
      <div className="post-detail">
        <div className="post-detail__scroll">
          <div className="detail-skeleton" role="status" aria-label="Загрузка" />
        </div>
      </div>
    )
  }

  return (
    <div className="post-detail">
      <div className="post-detail__scroll">
        <div className="post-detail__content">
          <h1>{post.title}</h1>
          <p className="post-detail__author">
            {statusLabels[post.status] || post.status} · {new Intl.DateTimeFormat('ru-RU', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }).format(new Date(post.created_at))}
          </p>

          <div className="post-detail__tags">
            <span className={`post-detail__status post-detail__status--${post.status}`}>
              {statusLabels[post.status] || post.status}
            </span>
            <span>{post.type === 'suggestion' ? '💡 Предложение' : '🐛 Баг'}</span>
          </div>

          <article className="post-detail__body">
            <section className="post-detail__section">
              <h2>Описание</h2>
              <p>{post.description}</p>
            </section>
          </article>

          <div className="post-detail__actions">
            <span className="post-detail__vote-count">▲ 0</span>
            <span className="post-detail__comment-count">💬 0</span>
            <button type="button" onClick={handleCopyLink}>
              Ссылка
            </button>
            <button type="button" onClick={handleShare}>
              Поделиться
            </button>
          </div>

          <section className="post-comments">
            <h2>
              Комментарии {comments.length > 0 && <span>({comments.length})</span>}
            </h2>

            {comments.length === 0 ? (
              <p className="post-comments__empty">Комментариев пока нет</p>
            ) : (
              <div className="post-comments__list">
                {comments.map((comment) => (
                  <CommentCard
                    key={comment.id}
                    comment={comment}
                    contentID={post.id}
                    adminModeEnabled={adminModeEnabled}
                    own={comment.author_id === user.user_id}
                    onDelete={() => loadPost()}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <CommentComposer
        contentId={post.id}
        userId={user.user_id}
        contentType="post"
        onSend={() => loadPost()}
      />
    </div>
  )
}
