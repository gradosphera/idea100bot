import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthResponse } from '../../supabase/types'
import {
  TRACKS,
  LOCATIONS,
  AUDIENCE_OPTIONS,
  AUDIENCE_ICONS,
  TAGS,
  TOTAL_QUARTERS,
  quarterToLabel,
  quarterToRange,
} from '../../config/tracks'
import type { InitiativeTrack } from '../../config/tracks'
import { checkDuplicate, createInitiative } from '../../supabase/initiatives'
import type { InitiativeTrack as InitiativeTrackType } from '../../supabase/initiatives'
import { haptic, closingConfirmation } from '../../platform/platformBridge'

// ---------- Утилиты ----------

function buildLocationAudience(location: string, audience: string[]): string {
  const parts = [location]
  if (audience.length > 0) {
    parts.push(audience.join(', '))
  }
  return parts.join(' — ')
}

// ---------- Компоненты ----------

export function InitiativeWizard({
  user,
  onClose,
  onCreated,
}: {
  user: AuthResponse
  onClose: () => void
  onCreated: () => void
}) {
  const [step, setStep] = useState(0)
  const [track, setTrack] = useState<InitiativeTrack | null>(null)
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState(LOCATIONS[0])
  const [audience, setAudience] = useState<string[]>([])
  const [expectedResult, setExpectedResult] = useState('')
  const [quarterStart, setQuarterStart] = useState(1)
  const [quarterEnd, setQuarterEnd] = useState(TOTAL_QUARTERS)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [duplicates, setDuplicates] = useState<string[]>([])
  const [showDuplicates, setShowDuplicates] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const duplicatesRef = useRef<HTMLDivElement>(null)

  // Закрытие дубликатов при клике вне
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (duplicatesRef.current && !duplicatesRef.current.contains(e.target as Node)) {
        setShowDuplicates(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // Debounced поиск дублей
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (title.length < 4) {
      setDuplicates([])
      setShowDuplicates(false)
      return
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await checkDuplicate(title)
        setDuplicates(results.map((r) => r.title))
        setShowDuplicates(results.length > 0)
      } catch {
        // ignore
      }
    }, 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [title])

  const canProceed =
    step === 0
      ? track !== null
      : step === 1
        ? title.trim().length >= 3
        : step === 2
          ? location !== ''
          : step === 3
            ? expectedResult.trim().length >= 5
            : step === 4
              ? quarterEnd >= quarterStart
              : true

  const handleNext = useCallback(() => {
    if (!canProceed) return
    haptic.selection()
    setStep((s) => s + 1)
  }, [canProceed])

  const handleBack = useCallback(() => {
    haptic.selection()
    if (step > 0) {
      setStep((s) => s - 1)
    } else {
      onClose()
    }
  }, [step, onClose])

  const toggleAudience = useCallback((option: string) => {
    setAudience((prev) =>
      prev.includes(option) ? prev.filter((a) => a !== option) : [...prev, option]
    )
    haptic.impact('light')
  }, [])

  const handleSubmit = useCallback(async () => {
    if (!track || !title.trim() || !location) return
    setLoading(true)
    setError('')
    closingConfirmation(false)
    try {
      const locationAudience = buildLocationAudience(location, audience)
      await createInitiative(
        {
          track: track as InitiativeTrackType,
          title: title.trim(),
          location_audience: locationAudience,
          expected_result: expectedResult.trim() || null,
          target_quarter_start: quarterStart,
          target_quarter_end: quarterEnd,
        },
        user.user_id,
        'telegram',
        [user.first_name, user.last_name || ''].filter(Boolean).join(' '),
      )
      haptic.notification('success')
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания')
      haptic.notification('error')
    } finally {
      setLoading(false)
    }
  }, [track, title, location, audience, expectedResult, quarterStart, quarterEnd, user, onCreated])

  // ---------- Рендер шагов ----------

  const renderStep0 = () => (
    <div className="initiative-wizard__track-select">
      {TRACKS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`initiative-wizard__track-card ${track === t.id ? 'initiative-wizard__track-card--active' : ''}`}
          style={{ borderColor: t.color }}
          onClick={() => { setTrack(t.id); haptic.impact('medium') }}
        >
          <span className="initiative-wizard__track-icon" style={{ color: t.color }}>
            {t.icon}
          </span>
          <strong>{t.label}</strong>
          <span>{t.description}</span>
        </button>
      ))}
    </div>
  )

  const renderStep1 = () => (
    <div className="initiative-wizard__input-group">
      <label htmlFor="iw-title">Заголовок</label>
      <input
        id="iw-title"
        type="text"
        value={title}
        maxLength={500}
        placeholder="Кратко опишите вашу идею..."
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
      />
      {showDuplicates && duplicates.length > 0 && (
        <div ref={duplicatesRef} className="initiative-wizard__duplicates">
          <p>⚠️ Похоже, что-то подобное уже есть:</p>
          <ul>
            {duplicates.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      <small>{title.length}/500</small>
    </div>
  )

  const renderStep2 = () => (
    <div className="initiative-wizard__input-group">
      <label>Локация</label>
      <div className="initiative-wizard__location-grid">
        {LOCATIONS.map((loc) => (
          <button
            key={loc}
            type="button"
            className={`initiative-wizard__location-btn ${location === loc ? 'initiative-wizard__location-btn--active' : ''}`}
            onClick={() => { setLocation(loc); haptic.impact('light') }}
          >
            {loc}
          </button>
        ))}
      </div>

      <label style={{ marginTop: '1rem' }}>Аудитория</label>
      <div className="initiative-wizard__audience-grid">
        {AUDIENCE_OPTIONS.map((opt) => {
          const selected = audience.includes(opt)
          return (
            <button
              key={opt}
              type="button"
              className={`initiative-wizard__audience-chip ${selected ? 'initiative-wizard__audience-chip--active' : ''}`}
              onClick={() => toggleAudience(opt)}
            >
              <span>{AUDIENCE_ICONS[opt]}</span> {opt}
            </button>
          )
        })}
      </div>
    </div>
  )

  const renderStep3 = () => (
    <div className="initiative-wizard__input-group">
      <label htmlFor="iw-result">Ожидаемый результат</label>
      <textarea
        id="iw-result"
        value={expectedResult}
        maxLength={2000}
        placeholder="Что изменится после реализации?"
        onChange={(e) => setExpectedResult(e.target.value)}
        autoFocus
        rows={6}
      />
      <small>{expectedResult.length}/2000</small>
    </div>
  )

  const renderStep4 = () => (
    <div className="initiative-wizard__input-group">
      <label>Сроки реализации</label>
      <div className="initiative-wizard__quarter-row">
        <div>
          <small>Начало</small>
          <select
            value={quarterStart}
            onChange={(e) => setQuarterStart(Number(e.target.value))}
          >
            {Array.from({ length: TOTAL_QUARTERS }, (_, i) => i + 1).map((q) => (
              <option key={q} value={q}>{quarterToLabel(q)}</option>
            ))}
          </select>
        </div>
        <div>
          <small>Конец</small>
          <select
            value={quarterEnd}
            onChange={(e) => setQuarterEnd(Number(e.target.value))}
          >
            {Array.from({ length: TOTAL_QUARTERS }, (_, i) => i + 1).map((q) => (
              <option key={q} value={q}>{quarterToLabel(q)}</option>
            ))}
          </select>
        </div>
      </div>
      <p className="initiative-wizard__quarter-range">
        {quarterToRange(quarterStart, quarterEnd)}
      </p>
    </div>
  )

  const renderStep5 = () => {
    const trackData = TRACKS.find((t) => t.id === track)
    return (
      <div className="initiative-wizard__preview">
        <h3>Проверьте данные</h3>
        <dl>
          <dt>Трек</dt>
          <dd>{trackData?.icon} {trackData?.label}</dd>

          <dt>Заголовок</dt>
          <dd><strong>{title}</strong></dd>

          <dt>Локация / Аудитория</dt>
          <dd>{buildLocationAudience(location, audience)}</dd>

          {expectedResult && (
            <>
              <dt>Ожидаемый результат</dt>
              <dd>{expectedResult}</dd>
            </>
          )}

          <dt>Сроки</dt>
          <dd>{quarterToRange(quarterStart, quarterEnd)}</dd>

          {trackData && TAGS[track] && (
            <>
              <dt>Подходящие теги</dt>
              <dd>
                <div className="initiative-wizard__tags">
                  {TAGS[track].map((tag) => (
                    <span key={tag} className="initiative-wizard__tag">{tag}</span>
                  ))}
                </div>
              </dd>
            </>
          )}
        </dl>
      </div>
    )
  }

  const stepLabels = [
    'Трек',
    'Заголовок',
    'Локация и аудитория',
    'Ожидаемый результат',
    'Сроки',
    'Проверка',
  ]

  return (
    <div className="initiative-wizard">
      <div className="initiative-wizard__header">
        <button type="button" onClick={handleBack}>
          ← Назад
        </button>
        <h2>{stepLabels[step]}</h2>
        <span className="initiative-wizard__step">{step + 1} / 6</span>
      </div>

      <div className="initiative-wizard__content">
        {step === 0 && renderStep0()}
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
        {step === 4 && renderStep4()}
        {step === 5 && renderStep5()}
      </div>

      {error && <p className="initiative-wizard__error">{error}</p>}

      <div className="initiative-wizard__footer">
        {step < 5 ? (
          <button
            className="initiative-wizard__next-btn"
            onClick={handleNext}
            disabled={!canProceed}
            type="button"
          >
            Далее
          </button>
        ) : (
          <button
            className="initiative-wizard__submit-btn"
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
