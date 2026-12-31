import { useCallback, useEffect, useRef, useState } from 'react'
import { getInitiative, toggleVote, type Initiative, type InitiativeComment, type InitiativeModeratorStatus } from '../../supabase/initiatives'
import type { AuthResponse } from '../../supabase/types'
import { haptic, sharePost, backButton } from '../../platform/platformBridge'
import { CommentCard } from './CommentCard'
import { CommentComposer } from './CommentComposer'
import { getTrackLabel, getTrackIcon, getTrackColor, quarterToRange } from '../../config/tracks'
import { TelegramIcon } from '../../components/TelegramIcon'

export function InitiativeDetail({
  initiativeId,
  miniAppURL,
  user,
  onClose,
  onRefresh,
}: {
  initiativeId: number
  miniAppURL: string
  user: AuthResponse
  onClose: () => void
  onRefresh?: () => void
}) {
  const [initiative, setInitiative] = useState<Initiative | null>(null)
  const [comments, setComments] = useState<InitiativeComment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [voting, setVoting] = useState(false)
  const [userVoteValue, setUserVoteValue] = useState<1 | -1 | 0>(0)
  const [replyTo, setReplyTo] = useState<InitiativeComment['reply_to']>(null)
  const initiativeRef = useRef<Initiative | null>(null)

  const loadInitiative = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const result = await getInitiative(initiativeId, user.user_id)
      setInitiative(result.initiative)
      initiativeRef.current = result.initiative
      setComments(result.comments)
      // Sync user vote value from server
      setUserVoteValue((result.initiative.user_vote_value ?? 0) as 1 | -1 | 0)
      // Refresh main list to update counters
      onRefresh?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
    }
  }, [initiativeId, user.user_id, onRefresh])

  useEffect(() => {
    loadInitiative()
  }, [loadInitiative])



  const pointerStartX = useRef(0)
  const pointerStartY = useRef(0)
  const swiping = useRef(false)

  useEffect(() => {
    document.documentElement.classList.add('modal-open')

    // Telegram SDK загружается асинхронно — retry пока postEvent/onEvent не доступны
    let cancelled = false
    const subscribe = () => {
      if (cancelled) return

      const tg = window.Telegram?.WebApp
      if (tg && typeof (tg as any).postEvent === 'function') {
        // Telegram SDK готов
        try {
          backButton.show()
          backButton.onClick(onClose)
        } catch { /* ignore */ }
        return
      }

      // MAX SDK загружается синхронно — проверяем сразу
      const wb = window.WebApp
      if (wb && (typeof (wb as any).showBackButton === 'function' || (wb as any).BackButton)) {
        try {
          backButton.show()
          backButton.onClick(onClose)
        } catch { /* ignore */ }
        return
      }

      // Telegram SDK ещё не готов — retry
      setTimeout(subscribe, 100)
    }
    setTimeout(subscribe, 50)

    return () => {
      cancelled = true
      document.documentElement.classList.remove('modal-open')
      try {
        backButton.offClick(onClose)
        backButton.hide()
      } catch { /* ignore */ }
    }
  }, [])

  // Swipe left / pull from left edge to go back
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      // Only left edge swipe (within 30px from left edge)
      if (e.clientX > 30) return
      pointerStartX.current = e.clientX
      pointerStartY.current = e.clientY
      swiping.current = true
    }
    const handlePointerUp = (e: PointerEvent) => {
      if (!swiping.current) return
      swiping.current = false
      const dx = e.clientX - pointerStartX.current
      const dy = Math.abs(e.clientY - pointerStartY.current)
      // Swipe right at least 60px with minimal vertical drift
      if (dx > 60 && dy < 80) {
        onClose()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown, { passive: true })
    document.addEventListener('pointerup', handlePointerUp, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('pointerup', handlePointerUp)
    }
  }, [onClose])

  const handleUpvote = useCallback(async () => {
    const current = initiativeRef.current
    if (!current || voting) return
    setVoting(true)
    try {
      await toggleVote(current.id, user.user_id, 'telegram', 1)
      setUserVoteValue((prev) => prev === 1 ? 0 : 1)
      await loadInitiative()
      onRefresh?.()
    } catch (err) {
      console.error('[InitiativeDetail] upvote error:', err)
      alert('Ошибка upvote: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setVoting(false)
    }
  }, [user.user_id, voting, loadInitiative, onRefresh])

  const handleDownvote = useCallback(async () => {
    const current = initiativeRef.current
    if (!current || voting) return
    setVoting(true)
    try {
      await toggleVote(current.id, user.user_id, 'telegram', -1)
      setUserVoteValue((prev) => prev === -1 ? 0 : -1)
      await loadInitiative()
      onRefresh?.()
    } catch (err) {
      console.error('[InitiativeDetail] downvote error:', err)
      alert('Ошибка downvote: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setVoting(false)
    }
  }, [user.user_id, voting, loadInitiative, onRefresh])

  const handleShare = useCallback(() => {
    if (!initiative) return
    const link = `${miniAppURL}#/post/${initiative.id}`
    sharePost(initiative.title, link)
    haptic.notification('success')
  }, [initiative, miniAppURL])

  const handleCopyLink = useCallback(async () => {
    if (!initiative) return
    const link = `${miniAppURL}#/post/${initiative.id}`
    try {
      await navigator.clipboard.writeText(link)
      haptic.notification('success')
    } catch {
      haptic.notification('error')
    }
  }, [initiative, miniAppURL])

  const trackLabel = initiative ? getTrackLabel(initiative.track) : ''
  const trackIcon = initiative ? getTrackIcon(initiative.track) : ''
  const trackColor = initiative ? getTrackColor(initiative.track) : '#1a237e'

  // Парсим локацию и аудиторию
  const parts = initiative?.location_audience ? initiative.location_audience.split(' — ') : []
  const location = parts[0] || ''
  const audience = parts[1] || null

  console.log('[InitiativeDetail] render:', { error, loading, initiative: !!initiative, trackLabel, location })

  if (error) {
    return (
      <div className="post-detail">
        <div className="post-detail__scroll">
          <div className="board-state">
            <p>{error}</p>
            <button type="button" onClick={loadInitiative}>
              Повторить
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (loading || !initiative) {
    return (
      <div className="post-detail">
        <div className="post-detail__scroll">
          <div className="detail-skeleton" role="status" aria-label="Загрузка" />
        </div>
      </div>
    )
  }

  // Показываем сообщение если инициатива отклонена
  if (initiative.moderator_status === 'rejected' as InitiativeModeratorStatus) {
    return (
      <div className="post-detail">
        <div className="post-detail__scroll">
          <div className="post-detail__content">
            <h1>{initiative.title}</h1>
            <div className="post-detail__tags">
              <span
                className="post-detail__status"
                style={{ backgroundColor: '#ffebee', color: '#c62828' }}
              >
                ❌ Отклонена
              </span>
            </div>
            <div className="post-detail__section">
              <p>К сожалению, ваша инициатива не прошла модерацию и была отклонена.</p>
            </div>
            <div className="board-state">
              <button type="button" onClick={onClose}>
                Назад
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const stageLabels: Record<string, string> = {
    pre_forum: 'До форума',
    forum_offline: 'Очный форум',
    post_forum: 'После форума',
  }

  return (
    <div className="post-detail">
      <div className="post-detail__scroll">
        <div className="post-detail__header">
          <button type="button" className="post-detail__back-btn" onClick={onClose} aria-label="Назад">
            <span className="post-detail__back-btn-arrow">←</span>
            Назад
          </button>
        </div>
        <div className="post-detail__content">
          <h1>{initiative.title}</h1>

          <p className="post-detail__author">
            {stageLabels[initiative.stage] || initiative.stage} · {initiative.created_at
              ? new Intl.DateTimeFormat('ru-RU', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                }).format(new Date(initiative.created_at))
              : ''}
          </p>

          <div className="post-detail__tags">
            <span
              className={`post-detail__status post-detail__status--approved`}
              style={{ backgroundColor: trackColor + '20', color: trackColor }}
            >
              {trackIcon} {trackLabel}
            </span>
            {initiative.moderator_status === 'approved' && (
              <span className="post-detail__status post-detail__status--approved">
                ✅ Одобрена
              </span>
            )}
            {initiative.moderator_status === 'pending' && (
              <span className="post-detail__status" style={{ backgroundColor: '#fff3e0', color: '#e65100' }}>
                ⏳ На модерации
              </span>
            )}
            {initiative.moderator_status === 'rejected' && (
              <span className="post-detail__status" style={{ backgroundColor: '#ffebee', color: '#c62828' }}>
                ❌ Отклонена
              </span>
            )}
          </div>

          {/* Локация и аудитория */}
          {location && (
            <div className="post-detail__section">
              <h2>Локация</h2>
              <p>{location}</p>
              {audience && <p className="post-detail__audience">{audience}</p>}
            </div>
          )}

          {/* Ожидаемый результат */}
          {initiative.expected_result && (
            <div className="post-detail__section">
              <h2>Ожидаемый результат</h2>
              <p>{initiative.expected_result}</p>
            </div>
          )}

          {/* Сроки */}
          {initiative.target_quarter_start && initiative.target_quarter_end && (
            <div className="post-detail__section">
              <h2>Сроки</h2>
              <p>{quarterToRange(initiative.target_quarter_start, initiative.target_quarter_end)}</p>
            </div>
          )}

          {/* Источник */}
          {initiative.platform || initiative.author_name ? (
            <div className="post-detail__section">
              <h2>Источник</h2>
              <p>
                {initiative.platform === 'telegram' && 'Telegram'}
                {initiative.platform === 'max' && 'MAX'}
                {initiative.platform === 'web' && '🌐 Сайт'}
                {!initiative.platform && '🌐 Веб'}
                {initiative.author_name && ` · ${initiative.author_name}`}
              </p>
            </div>
          ) : null}

          {/* Действия */}
          <div className="post-detail__actions">
            <button
              type="button"
              className={`post-detail__vote-btn ${userVoteValue === 1 ? 'post-detail__vote-btn--active' : ''}`}
              onClick={handleUpvote}
              disabled={voting}
            >
              <TelegramIcon name="thumb-up" />
              <span>{initiative.upvotes_count ?? 0}</span>
            </button>
            <button
              type="button"
              className={`post-detail__vote-btn ${userVoteValue === -1 ? 'post-detail__vote-btn--active' : ''}`}
              onClick={handleDownvote}
              disabled={voting}
            >
              <TelegramIcon name="thumb-down" />
              <span>{initiative.downvotes_count ?? 0}</span>
            </button>
            <button type="button" onClick={handleCopyLink}>
              Ссылка
            </button>
            <button type="button" onClick={handleShare}>
              Поделиться
            </button>
          </div>

          {/* Комментарии */}
          <section className="post-comments">
            <h2>
              Комментарии {comments.length > 0 && <span>({comments.length})</span>}
            </h2>

            {comments.length === 0 ? (
              <p className="post-comments__empty">Комментариев пока нет</p>
            ) : (
              <div className="post-comments__list">
                {comments.map((comment) => {
                  const isOwn = comment.author_key === user.user_id
                  const authorFullName = comment.author_name
                  // Используем photo_base64 из базы
                  const photoBase64 = comment.author_photo_base64
                  return (
                    <CommentCard
                      key={comment.id}
                      comment={{
                        id: comment.id,
                        post_id: String(comment.initiative_id),
                        author_id: comment.author_key,
                        author: {
                          id: comment.author_key,
                          first_name: authorFullName,
                          username: isOwn ? user.username : null,
                          photo_url: null,
                        },
                        body: comment.body,
                        is_official: comment.is_official,
                        created_at: comment.created_at,
                      }}
                      authorPhotoBase64={photoBase64}
                      replyTo={comment.reply_to}
                      onReply={() => {
                        setReplyTo({
                          id: comment.id,
                          author_name: comment.author_name,
                          body: comment.body,
                        })
                        // Scroll to composer
                        window.requestAnimationFrame(() => {
                          const composer = document.querySelector('.comment-composer textarea')
                          if (composer) (composer as HTMLTextAreaElement).focus()
                        })
                      }}
                    />
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <CommentComposer
        contentId={String(initiative.id)}
        userId={user.user_id}
        userName={user.first_name + (user.last_name ? ` ${user.last_name}` : '')}
        userPhotoUrl={user.photo_url}
        platform={user.platform}
        contentType="initiative"
        onSend={() => loadInitiative()}
        replyTo={replyTo}
        setReplyTo={setReplyTo}
      />
    </div>
  )
}
