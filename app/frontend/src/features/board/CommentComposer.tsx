import { useState, useRef } from 'react'
import { haptic } from '../../platform/platformBridge'
import { TelegramIcon } from '../../components/TelegramIcon'
import type { ReplyToInfo } from './CommentCard'

export interface CommentComposerProps {
  contentId: string
  userId: string
  userName?: string
  /** URL аватара пользователя (скачивается при отправке) */
  userPhotoUrl?: string | null
  contentType: 'post' | 'initiative'
  platform: 'telegram' | 'max'
  onSend: () => void
  /** Комментарий, на который отвечаем */
  replyTo?: ReplyToInfo | null
  /** Очистить режим ответа */
  setReplyTo: (reply: ReplyToInfo | null) => void
}

export function CommentComposer({
  contentId,
  userId,
  userName = '',
  userPhotoUrl = null,
  contentType,
  platform = 'telegram',
  onSend,
  replyTo,
  setReplyTo,
}: CommentComposerProps) {
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleSubmit = async () => {
    if (!body.trim() || loading) return
    setLoading(true)
    setError('')

    try {
      if (contentType === 'initiative') {
        const { addComment, urlToBase64 } = await import('../../supabase/initiatives')

        // Скачиваем реальное фото из Telegram
        let photoBase64: string | null = null
        if (userPhotoUrl) {
          try {
            photoBase64 = await urlToBase64(userPhotoUrl)
          } catch {
            // Ignore download errors — comment will still be saved
          }
        }

        await addComment(
          Number(contentId),
          userId,
          userName,
          body.trim(),
          platform,
          photoBase64,
          false,
          replyTo?.id,
        )
      } else {
        const { createComment } = await import('../../supabase/content')
        await createComment(contentId, userId, body.trim(), false)
      }
      setBody('')
      setReplyTo(null)
      haptic.notification('success')
      onSend()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка отправки')
      haptic.notification('error')
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSubmit()
    }
  }

  return (
    <div className="comment-composer">
      {replyTo && (
        <div className="comment-composer__reply">
          <span>
            <strong>Ответ для {replyTo.author_name}</strong>
            <small>{replyTo.body}</small>
          </span>
          <button
            type="button"
            aria-label="Отменить ответ"
            onClick={() => setReplyTo(null)}
          >
            ×
          </button>
        </div>
      )}
      <div className="comment-composer__row">
        <textarea
          ref={textareaRef}
          value={body}
          maxLength={2000}
          placeholder={replyTo ? `Ответ для ${replyTo.author_name}...` : 'Написать комментарий...'}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={3}
        />
        {error && <p className="comment-composer__error">{error}</p>}
        <button
          className="comment-composer__send"
          onClick={handleSubmit}
          disabled={!body.trim() || loading}
          type="button"
        >
          {loading ? '...' : <TelegramIcon name="send" />}
        </button>
      </div>
    </div>
  )
}
