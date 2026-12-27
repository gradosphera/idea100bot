import { useState, useRef } from 'react'
import { haptic } from '../../platform/platformBridge'

export interface CommentComposerProps {
  /** Уникальный ID контента (post_id или initiative_id) */
  contentId: string
  /** Ключ пользователя */
  userId: string
  /** Имя пользователя для комментария */
  userName?: string
  /** URL аватара пользователя (скачивается при отправке) */
  userPhotoUrl?: string | null
  /** Тип контента: 'post' или 'initiative' */
  contentType: 'post' | 'initiative'
  /** Платформа пользователя: 'telegram' | 'max' */
  platform: 'telegram' | 'max'
  /** Callback при успешной отправке */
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

    console.log('[CommentComposer] submit:', {
      contentType,
      userPhotoUrl,
      userName,
      contentId,
    })

    try {
      if (contentType === 'initiative') {
        const { addComment, urlToBase64 } = await import('../../supabase/initiatives')

        let photoBase64: string | null = null
        if (userPhotoUrl) {
          console.log('[CommentComposer] downloading avatar:', userPhotoUrl)
          try {
            photoBase64 = await urlToBase64(userPhotoUrl)
            console.log('[CommentComposer] avatar result:', photoBase64 ? `OK (${photoBase64.length} chars)` : 'NULL')
          } catch (downloadErr) {
            console.error('[CommentComposer] avatar download error:', downloadErr)
          }
        } else {
          console.warn('[CommentComposer] no userPhotoUrl provided')
        }

        console.log('[CommentComposer] calling addComment with photoBase64:', photoBase64 ? 'present' : 'NULL')
        await addComment(Number(contentId), userId, userName, body.trim(), platform, photoBase64, false)
      } else {
        const { createComment } = await import('../../supabase/content')
        await createComment(contentId, userId, body.trim(), false)
      }
      setBody('')
      haptic.notification('success')
      onSend()
    } catch (err) {
      console.error('[CommentComposer] submit error:', err)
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
