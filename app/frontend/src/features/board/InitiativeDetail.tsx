import { useCallback, useEffect, useRef, useState } from 'react'
import { getInitiative, toggleVote, type Initiative, type InitiativeComment, urlToBase64 } from '../../supabase/initiatives'
import type { AuthResponse } from '../../supabase/types'
import { haptic, backButton, sharePost } from '../../platform/platformBridge'
import { CommentCard } from './CommentCard'
import { CommentComposer } from './CommentComposer'
import { getTrackLabel, getTrackIcon, getTrackColor, quarterToRange } from '../../config/tracks'

export function InitiativeDetail({
  initiativeId,
  miniAppURL,
  user,
  adminModeEnabled,
  onClose,
}: {
  initiativeId: number
  miniAppURL: string
  user: AuthResponse
  adminModeEnabled: boolean
  onClose: () => void
}) {
  const [initiative, setInitiative] = useState<Initiative | null>(null)
  const [comments, setComments] = useState<InitiativeComment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [voting, setVoting] = useState(false)
  const [userPhotoBase64, setUserPhotoBase64] = useState<string | null>(null)
  const initiativeRef = useRef<Initiative | null>(null)

  const loadInitiative = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const result = await getInitiative(initiativeId)
      setInitiative(result.initiative)
      initiativeRef.current = result.initiative
      setComments(result.comments)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
    }
  }, [initiativeId])

  useEffect(() => {
    loadInitiative()
  }, [loadInitiative])

  // Загружаем аватар пользователя в base64
  useEffect(() => {
    const photoUrl = user.photo_url
    if (!photoUrl) return
    urlToBase64(photoUrl).then((b64) => {
      if (b64) setUserPhotoBase64(b64)
    })
  }, [user.photo_url])

  useEffect(() => {
    document.documentElement.classList.add('modal-open')
    let intervalId: ReturnType<typeof setInterval> | undefined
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

    // Telegram BackButton инициализируется асинхронно
    // Сначала ждём появления объекта, потом показываем
    if (!backButton.exists) {
      intervalId = setInterval(() => {
        attempts++
        if (backButton.exists && setupBackButton()) {
          clearInterval(intervalId!)
          intervalId = undefined
        } else if (attempts >= maxAttempts) {
          clearInterval(intervalId!)
          intervalId = undefined
        }
      }, 100)
    } else {
      setupBackButton()
    }

    return () => {
      document.documentElement.classList.remove('modal-open')
      if (intervalId) {
        clearInterval(intervalId)
      }
      try {
        backButton.offClick(onClose)
        backButton.hide()
      } catch {
        // BackButton not supported
      }
    }
  }, [onClose])

  const handleVote = useCallback(async () => {
    const current = initiativeRef.current
    if (!current || voting) return
    setVoting(true)
    console.log('[InitiativeDetail] handleVote:', { initiativeId: current.id, user_id: user.user_id })
    try {
      await toggleVote(current.id, user.user_id, 'telegram')
      console.log('[InitiativeDetail] vote toggled, reloading...')
      await loadInitiative()
      console.log('[InitiativeDetail] reloaded')
      haptic.notification('success')
    } catch (err) {
      console.error('[InitiativeDetail] vote error:', err)
      haptic.notification('error')
    } finally {
      setVoting(false)
    }
  }, [user.user_id, voting, loadInitiative])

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
  if (initiative.moderator_status === 'rejected') {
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
            <span className="post-detail__status post-detail__status--approved">
              ✅ Одобрена
            </span>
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
          <div className="post-detail__section">
            <h2>Источник</h2>
            <p>
              {initiative.platform === 'telegram' && '✈️ Telegram'}
              {initiative.platform === 'max' && '💜 MAX'}
              {initiative.platform === 'web' && '🌐 Сайт'}
              {initiative.author_name && ` · ${initiative.author_name}`}
            </p>
          </div>

          {/* Действия */}
          <div className="post-detail__actions">
            <button
              type="button"
              className="post-detail__vote-btn"
              onClick={handleVote}
              disabled={voting}
            >
              ▲ {initiative.votes_count ?? 0}
            </button>
            <span className="post-detail__comment-count">💬 {comments.length}</span>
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
                  // Используем photo_base64 из базы (для всех) или фото текущего пользователя
                  const photoBase64 = comment.author_photo_base64 || (isOwn ? userPhotoBase64 : null)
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
                          photo_url: null, // используем photo_base64
                        },
                        body: comment.body,
                        is_official: comment.is_official,
                        created_at: comment.created_at,
                      }}
                      contentID={String(initiative.id)}
                      adminModeEnabled={adminModeEnabled}
                      own={isOwn}
                      onDelete={() => loadInitiative()}
                      authorPhotoBase64={photoBase64}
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
        userPhotoBase64={userPhotoBase64}
        contentType="initiative"
        onSend={() => loadInitiative()}
      />
    </div>
  )
}
