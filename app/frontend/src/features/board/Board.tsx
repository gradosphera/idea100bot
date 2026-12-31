import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthResponse } from '../../supabase/types'
import { listInitiatives, listUserInitiatives, type Initiative } from '../../supabase/initiatives'
import type { InitiativeTrack } from '../../config/tracks'
import { SuggestionCard } from './SuggestionCard'
import { InitiativeDetail } from './InitiativeDetail'
import { TelegramIcon } from '../../components/TelegramIcon'

export function BoardWithDetail({
  active,
  user,
  miniAppURL,
  onCreate,
}: {
  active: boolean
  user: AuthResponse
  miniAppURL: string
  onCreate: () => void
}) {
  const [initiatives, setInitiatives] = useState<Initiative[]>([])
  const [total, setTotal] = useState(-1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedInitiative, setSelectedInitiative] = useState<Initiative | null>(null)
  const [track, setTrack] = useState<'all' | InitiativeTrack>('all')
  const [myIdeasMode, setMyIdeasMode] = useState(false)
  const [sort, setSort] = useState<'rating' | 'newest'>('rating')
  const [query, setQuery] = useState('')
  const [searchActive, setSearchActive] = useState(false)
  const [offset, setOffset] = useState<number | undefined>(undefined)
  const [loadingMore, setLoadingMore] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)

  // Single ref object — avoids multiple useEffects
  const state = useRef({
    myIdeasMode: false,
    track: 'all' as 'all' | InitiativeTrack,
    sort: 'rating' as 'rating' | 'newest',
    query: '',
    userId: '',
  })
  useEffect(() => {
    state.current = { myIdeasMode, track, sort, query, userId: user.user_id }
  }, [myIdeasMode, track, sort, query, user.user_id])

  const requestInProgress = useRef(false)
  const pageLoading = useRef(false)

  const loadInitiatives = useCallback(async (pageOffset?: number) => {
    if (pageOffset === undefined && requestInProgress.current) return
    if (pageOffset !== undefined && pageLoading.current) return

    if (pageOffset === undefined) requestInProgress.current = true

    try {
      if (pageOffset !== undefined) {
        pageLoading.current = true
        setLoadingMore(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const s = state.current
      const currentInitiatives = initiativesRef.current

      if (s.myIdeasMode) {
        const result = await listUserInitiatives(
          s.userId,
          s.track !== 'all' ? s.track : undefined,
        )
        setInitiatives(result)
        setTotal(result.length)
        setOffset(0)
      } else {
        const currentOffset = pageOffset !== undefined ? pageOffset : currentInitiatives.length
        const result = await listInitiatives(
          s.track !== 'all' ? s.track : undefined,
          s.sort,
          s.query,
          10,
          currentOffset,
        )
        setInitiatives((prev) => pageOffset !== undefined ? [...prev, ...result.items] : result.items)
        setTotal(result.total)
        setOffset(result.next_offset)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
      setLoadingMore(false)
      if (pageOffset !== undefined) pageLoading.current = false
      if (pageOffset === undefined) requestInProgress.current = false
    }
  }, [])

  const initiativesRef = useRef<Initiative[]>([])
  useEffect(() => { initiativesRef.current = initiatives }, [initiatives])

  useEffect(() => {
    if (active) {
      requestInProgress.current = false
      initiativesRef.current = []
      setInitiatives([])
      setOffset(undefined)
      loadInitiatives()
    }
  }, [active, loadInitiatives])

  const loadMore = useCallback(() => {
    if (offset !== undefined && !pageLoading.current && !requestInProgress.current) {
      loadInitiatives(offset)
    }
  }, [offset, loadInitiatives])

  const handleOpenCard = useCallback((initiative: Initiative) => {
    setSelectedInitiative(initiative)
  }, [])

  const handleCloseDetail = useCallback(() => {
    setSelectedInitiative(null)
  }, [])

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault()
    setSearchActive(true)
    requestInProgress.current = false
    loadInitiatives()
  }, [loadInitiatives])

  const handleResetSearch = useCallback(() => {
    setQuery('')
    setSearchActive(false)
    requestInProgress.current = false
    loadInitiatives()
  }, [loadInitiatives])

  // IntersectionObserver — only observe when we have more data to load
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (offset === undefined || !sentinelRef.current || !boardRef.current) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !pageLoading.current && !requestInProgress.current) {
          loadMore()
        }
      },
      { root: boardRef.current, rootMargin: '400px' } // Load more aggressively
    )

    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [offset, loadMore])

  return (
    <>
      <div className="board" ref={boardRef}>
        <header className="mtonga__hero">
          <div className="mtonga__hero-inner">
            <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Идеи 100-летия" className="mtonga__logo" />
            <h1 className="mtonga__title">Идеи 100-летия</h1>
          </div>
        </header>

        <div className="board-feed-header">
          <div className="mtonga-search-row">
            <form className="mtonga-search" onSubmit={handleSearch}>
              <TelegramIcon name="search" />
              <input
                value={query}
                maxLength={120}
                placeholder="Поиск идей..."
                aria-label="Поиск идей"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button type="button" onClick={handleResetSearch}>
                  <TelegramIcon name="close" />
                </button>
              )}
            </form>
            <button
              type="button"
              className="mtonga-create-button"
              aria-label="Добавить идею"
              onClick={onCreate}
            >
              <TelegramIcon name="create" />
            </button>
          </div>

          <div className="mtonga-tabs-wrapper">
            <button
              className="mtonga-tab-arrow mtonga-tab-arrow--left"
              aria-label="Назад"
              onClick={() => {
                const el = document.querySelector('.mtonga-tabs-scroll')
                if (el) el.scrollBy({ left: -200, behavior: 'smooth' })
              }}
              type="button"
            >
              ‹
            </button>
            <div className="mtonga-tabs-scroll">
              <div className="mtonga-tabs">
                <button
                  className={`mtonga-tab ${!myIdeasMode && track === 'all' ? 'mtonga-tab--active' : ''}`}
                  onClick={() => { setMyIdeasMode(false); setTrack('all') }}
                  type="button"
                >
                  Все
                </button>
                <button
                  className={`mtonga-tab ${myIdeasMode ? 'mtonga-tab--active' : ''}`}
                  onClick={() => setMyIdeasMode(true)}
                  type="button"
                >
                  Мои идеи
                </button>
                <button
                  className={`mtonga-tab ${!myIdeasMode && track === 'routes' ? 'mtonga-tab--active' : ''}`}
                  onClick={() => { setMyIdeasMode(false); setTrack('routes') }}
                  type="button"
                >
                  Маршруты
                </button>
                <button
                  className={`mtonga-tab ${!myIdeasMode && track === 'blagoustroystvo' ? 'mtonga-tab--active' : ''}`}
                  onClick={() => { setMyIdeasMode(false); setTrack('blagoustroystvo') }}
                  type="button"
                >
                  Благоустройство
                </button>
                <button
                  className={`mtonga-tab ${!myIdeasMode && track === 'events' ? 'mtonga-tab--active' : ''}`}
                  onClick={() => { setMyIdeasMode(false); setTrack('events') }}
                  type="button"
                >
                  События
                </button>
                <button
                  className={`mtonga-tab ${!myIdeasMode && track === 'infopolicy' ? 'mtonga-tab--active' : ''}`}
                  onClick={() => { setMyIdeasMode(false); setTrack('infopolicy') }}
                  type="button"
                >
                  Инфополитика
                </button>
              </div>
            </div>
            <button
              className="mtonga-tab-arrow mtonga-tab-arrow--right"
              aria-label="Вперёд"
              onClick={() => {
                const el = document.querySelector('.mtonga-tabs-scroll')
                if (el) el.scrollBy({ left: 200, behavior: 'smooth' })
              }}
              type="button"
            >
              ›
            </button>
          </div>
        </div>

        <div className="board-feed-toolbar">
          {loading ? (
            <span className="count-skeleton" aria-hidden="true" />
          ) : (
            <h2>{myIdeasMode ? 'Мои идеи' : `Всего идей: ${total}`}</h2>
          )}
          <label className="mtonga-sort-dropdown">
            <TelegramIcon name="chevron" />
            <select
              value={sort}
              aria-label="Сортировка"
              onChange={(e) => setSort(e.target.value as 'rating' | 'newest')}
            >
              <option value="rating">По рейтингу</option>
              <option value="newest">По новизне</option>
            </select>
          </label>
        </div>

        {error ? (
          <div className="board-state">
            <p>{error}</p>
            <button type="button" onClick={() => loadInitiatives()}>
              Повторить
            </button>
          </div>
        ) : loading ? (
          <div className="feed-skeleton" role="status" aria-label="Загрузка">
            <i />
            <i />
            <i />
            <i />
          </div>
        ) : initiatives.length === 0 ? (
          <div className="board-state board-state--empty">
            <h3>{myIdeasMode ? 'У вас пока нет идей' : 'Идей пока нет'}</h3>
            <p>
              {searchActive
                ? 'По вашему запросу ничего не найдено'
                : myIdeasMode
                  ? 'Ты ещё не опубликовал ни одного предложения или идеи.'
                  : 'Будьте первым — предложите идею!'}
            </p>
          </div>
        ) : (
          <>
            <div className="suggestion-list">
              {initiatives.map((initiative) => (
                <SuggestionCard
                  key={initiative.id}
                  initiative={initiative}
                  onOpen={handleOpenCard}
                />
              ))}
            </div>
            {offset !== undefined && (
            <div className="board-load-sentinel" ref={sentinelRef}>
              {loadingMore && (
                <div className="feed-skeleton" role="status">
                  <i />
                </div>
              )}
              {!loadingMore && error && (
                <>
                  <p className="board-load-sentinel__error">{error}</p>
                  <button type="button" onClick={loadMore}>
                    Повторить
                  </button>
                </>
              )}
            </div>
            )}
          </>
        )}

        <button
          className="mtonga-contribute-btn"
          type="button"
          onClick={onCreate}
        >
          + Внести вклад
        </button>
      </div>

      {selectedInitiative && (
        <InitiativeDetail
          initiativeId={selectedInitiative.id}
          miniAppURL={miniAppURL}
          user={user}
          onClose={handleCloseDetail}
          onRefresh={loadInitiatives}
        />
      )}
    </>
  )
}
