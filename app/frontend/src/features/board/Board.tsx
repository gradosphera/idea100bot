import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthResponse } from '../../supabase/types'
import { listInitiatives, listUserInitiatives, type Initiative } from '../../supabase/initiatives'
import type { InitiativeTrack } from '../../config/tracks'
import { SuggestionCard } from './SuggestionCard'
import { InitiativeDetail } from './InitiativeDetail'
import { TelegramIcon } from '../../components/TelegramIcon'
import './board.css'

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
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [track, setTrack] = useState<'all' | InitiativeTrack>('all')
  const [myIdeasMode, setMyIdeasMode] = useState(false)
  const [sort, setSort] = useState<'rating' | 'newest'>('rating')
  const [query, setQuery] = useState('')
  const [searchActive, setSearchActive] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | undefined>()
  const [loadingMore, setLoadingMore] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)
  const initiativesRef = useRef<Initiative[]>([])

  // Keep ref in sync with state so loadInitiatives always reads current data
  useEffect(() => {
    initiativesRef.current = initiatives
  }, [initiatives])

  const loadInitiatives = useCallback(async (cursor?: string) => {
    try {
      if (cursor) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const currentInitiatives = initiativesRef.current

      if (myIdeasMode) {
        const result = await listUserInitiatives(
          user.user_id,
          track !== 'all' ? track : undefined,
        )
        setInitiatives(result)
        setTotal(result.length)
        setNextCursor(undefined)
      } else {
        const result = await listInitiatives(
          track !== 'all' ? track : undefined,
          sort,
          query,
          20,
          cursor,
          cursor ? currentInitiatives[currentInitiatives.length - 1]?.id : undefined,
        )
        // Deduplicate by id before appending
        const prevIds = new Set(currentInitiatives.map((i) => i.id))
        const newItems = result.items.filter((item) => !prevIds.has(item.id))
        setInitiatives((prev) => cursor && newItems.length > 0 ? [...prev, ...newItems] : result.items)
        setTotal(result.total)
        setNextCursor(result.next_cursor)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [myIdeasMode, track, sort, query, user.user_id])

  useEffect(() => {
    if (active) {
      loadInitiatives()
    }
  }, [active, track, sort, query, myIdeasMode, loadInitiatives])

  const loadMore = useCallback(() => {
    if (nextCursor) {
      loadInitiatives(nextCursor)
    }
  }, [nextCursor, loadInitiatives])

  const handleOpenCard = useCallback((initiative: Initiative) => {
    setSelectedId(initiative.id)
  }, [])

  const handleCloseDetail = useCallback(() => {
    setSelectedId(null)
  }, [])

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault()
    setSearchActive(true)
    loadInitiatives()
  }, [loadInitiatives])

  const handleResetSearch = useCallback(() => {
    setQuery('')
    setSearchActive(false)
    loadInitiatives()
  }, [loadInitiatives])

  // IntersectionObserver для автоподгрузки при скролле
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sentinelRef.current || !nextCursor || loadingMore) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore()
        }
      },
      { root: boardRef.current, rootMargin: '200px' }
    )

    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [nextCursor, loadingMore, loadMore])

  const selectedInitiative = initiatives.find((i) => i.id === selectedId)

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
            {nextCursor && (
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
