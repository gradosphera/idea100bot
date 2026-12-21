import { useCallback, useState } from 'react'
import type { AuthResponse } from '../../supabase/types'
import { createPost } from '../../supabase/content'
import { haptic, closingConfirmation } from '../../platform/platformBridge'

export function PostWizard({
  user,
  onClose,
  onCreated,
}: {
  user: AuthResponse
  onClose: () => void
  onCreated: () => void
}) {
  const [step, setStep] = useState(0)
  const [type, setType] = useState<'suggestion' | 'bug' | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const canProceed = step === 0
    ? type !== null
    : step === 1
      ? title.trim().length > 0
      : description.trim().length > 0

  const handleNext = useCallback(() => {
    if (!canProceed) return
    haptic.selection()
    setStep((s) => s + 1)
  }, [canProceed])

  const handleSubmit = useCallback(async () => {
    if (!type || !title.trim() || !description.trim()) return
    setLoading(true)
    setError('')
    closingConfirmation(false)
    try {
      await createPost(type, title.trim(), description.trim(), user.user_id)
      haptic.notification('success')
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания')
      haptic.notification('error')
    } finally {
      setLoading(false)
    }
  }, [type, title, description, user.user_id, onCreated])

  // Обработка кнопки «Назад»
  const handleBackButton = useCallback(() => {
    if (step > 0) {
      setStep((s) => s - 1)
    } else {
      onClose()
    }
  }, [step, onClose])

  return (
    <div className="post-wizard">
      <div className="post-wizard__header">
        <button type="button" onClick={handleBackButton}>
          ← Назад
        </button>
        <h2>
          {step === 0 && 'Тип'}
          {step === 1 && 'Заголовок'}
          {step === 2 && 'Описание'}
        </h2>
        <span className="post-wizard__step">{step + 1} / 3</span>
      </div>

      <div className="post-wizard__content">
        {step === 0 && (
          <div className="post-wizard__type-select">
            <button
              className={`post-wizard__type-btn ${type === 'suggestion' ? 'post-wizard__type-btn--active' : ''}`}
              onClick={() => { setType('suggestion'); haptic.impact('light') }}
              type="button"
            >
              <span className="post-wizard__type-icon">💡</span>
              <span className="post-wizard__type-label">Предложение</span>
            </button>
            <button
              className={`post-wizard__type-btn ${type === 'bug' ? 'post-wizard__type-btn--active' : ''}`}
              onClick={() => { setType('bug'); haptic.impact('light') }}
              type="button"
            >
              <span className="post-wizard__type-icon">🐛</span>
              <span className="post-wizard__type-label">Баг</span>
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="post-wizard__input-group">
            <label htmlFor="post-title">Заголовок</label>
            <input
              id="post-title"
              type="text"
              value={title}
              maxLength={200}
              placeholder="Кратко опишите вашу идею..."
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>
        )}

        {step === 2 && (
          <div className="post-wizard__input-group">
            <label htmlFor="post-desc">Описание</label>
            <textarea
              id="post-desc"
              value={description}
              maxLength={5000}
              placeholder="Подробно опишите вашу идею или проблему..."
              onChange={(e) => setDescription(e.target.value)}
              autoFocus
              rows={8}
            />
          </div>
        )}

        {error && <p className="post-wizard__error">{error}</p>}
      </div>

      <div className="post-wizard__footer">
        {step < 2 ? (
          <button
            className="post-wizard__next-btn"
            onClick={handleNext}
            disabled={!canProceed}
            type="button"
          >
            Далее
          </button>
        ) : (
          <button
            className="post-wizard__submit-btn"
            onClick={handleSubmit}
            disabled={!canProceed || loading}
            type="button"
          >
            {loading ? 'Отправляю...' : 'Отправить'}
          </button>
        )}
      </div>
    </div>
  )
}
