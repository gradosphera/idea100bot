import { useState, useRef } from 'react'
import { haptic } from '../../platform/platformBridge'

export interface CommentComposerProps {
  contentId: string
  userId: string
  userName?: string
  /** URL аватара пользователя (скачивается при отправке) */
  userPhotoUrl?: string | null
  contentType: 'post' | 'initiative'
  platform: 'telegram' | 'max'
  onSend: () => void
}

export function CommentComposer({
  contentId,
  userId,
  userName = '',
  userPhotoUrl = null,
  contentType,
  platform = 'telegram',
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

        await addComment(Number(contentId), userId, userName, body.trim(), platform, photoBase64, false)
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
