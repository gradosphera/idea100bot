import { useState, useRef } from 'react'
import { haptic } from '../../platform/platformBridge'

export interface CommentComposerProps {
  /** Уникальный ID контента (post_id или initiative_id) */
  contentId: string
  /** Ключ пользователя */
  userId: string
  /** Имя пользователя для комментария */
  userName?: string
  /** Base64 аватар пользователя */
  userPhotoBase64?: string | null
  /** Тип контента: 'post' или 'initiative' */
  contentType: 'post' | 'initiative'
  /** Callback при успешной отправке */
  onSend: () => void
}

export function CommentComposer({
  contentId,
  userId,
  userName = '',
  userPhotoBase64 = null,
  contentType,
  onSend,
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
        const { addComment } = await import('../../supabase/initiatives')
        await addComment(Number(contentId), userId, userName, body.trim(), 'telegram', userPhotoBase64, false)
      } else {
        const { createComment } = await import('../../supabase/content')
        await createComment(contentId, userId, body.trim(), false)
      }
      setBody('')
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
      <textarea
        ref={textareaRef}
        value={body}
        maxLength={2000}
        placeholder="Написать комментарий..."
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
        {loading ? '...' : '→'}
      </button>
    </div>
  )
}
