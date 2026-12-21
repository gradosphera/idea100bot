import { useState, useRef } from 'react'
import { createComment } from '../../supabase/content'
import { haptic } from '../../platform/platformBridge'

export function CommentComposer({
  postId,
  userId,
  onSend,
}: {
  postId: string
  userId: string
  onSend: () => void
}) {
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleSubmit = async () => {
    if (!body.trim() || loading) return
    setLoading(true)
    setError('')
    try {
      await createComment(postId, userId, body.trim())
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
