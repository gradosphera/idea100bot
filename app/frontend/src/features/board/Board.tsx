import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthResponse } from '../../supabase/types'
import { listInitiatives, type Initiative } from '../../supabase/initiatives'
import type { InitiativeTrack } from '../../config/tracks'
import { InitiativeCard } from './InitiativeCard'
import { InitiativeDetail } from './InitiativeDetail'
import './board.css'

export function BoardWithDetail({
  active,
  user,
  miniAppURL,
  adminModeEnabled,
  onCreate,
}: {
  active: boolean
  user: AuthResponse
  miniAppURL: string
  adminModeEnabled: boolean
  onCreate: () => void
}) {
  const [initiatives, setInitiatives] = useState<Initiative[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [track, setTrack] = useState<'all' | InitiativeTrack>('all')
  const [sort, setSort] = useState<'rating' | 'newest'>('rating')
  const [query, setQuery] = useState('')
  const [searchActive, setSearchActive] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | undefined>()
  const [loadingMore, setLoadingMore] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)

  const loadInitiatives = useCallback(async (cursor?: string) => {
    try {
      if (cursor) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const result = await listInitiatives(
        track !== 'all' ? track : undefined,
        sort,
        query,
        20,
        cursor,
      )
      setInitiatives((prev) => cursor ? [...prev, ...result.items] : result.items)
      setTotal(result.total)
      setNextCursor(result.next_cursor)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [track, sort, query])

  useEffect(() => {
    if (active) {
      loadInitiatives()
    }
  }, [active, track, sort, query, loadInitiatives])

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

  const selectedInitiative = initiatives.find((i) => i.id === selectedId)

  return (
    <>
      <div className="board" ref={boardRef}>
        <header className="board__hero">
          <div className="board__brand">
            <h1 className="board__title">Идеи 100-летия</h1>
            <span className="board__kicker">Градосфера</span>
          </div>
        </header>

        <div className="board-feed-header">
          <form className="board-search" onSubmit={handleSearch}>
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
                ×
              </button>
            )}
          </form>
          <button
            type="button"
            className="board-create-button"
            aria-label="Добавить идею"
            onClick={onCreate}
          >
            +
          </button>

          <div className="board-tabs">
            <button
              className={`board-tab ${track === 'all' ? 'board-tab--active' : ''}`}
              onClick={() => setTrack('all')}
              type="button"
            >
              Все
            </button>
            <button
              className={`board-tab ${track === 'routes' ? 'board-tab--active' : ''}`}
              onClick={() => setTrack('routes')}
              type="button"
            >
              🗺️ Маршруты
            </button>
            <button
              className={`board-tab ${track === 'blagoustroystvo' ? 'board-tab--active' : ''}`}
              onClick={() => setTrack('blagoustroystvo')}
              type="button"
            >
              🌳 Благоустройство
            </button>
            <button
              className={`board-tab ${track === 'events' ? 'board-tab--active' : ''}`}
              onClick={() => setTrack('events')}
              type="button"
            >
              🎉 События
            </button>
            <button
              className={`board-tab ${track === 'infopolicy' ? 'board-tab--active' : ''}`}
              onClick={() => setTrack('infopolicy')}
              type="button"
            >
              📢 Инфополитика
            </button>
          </div>
        </div>

        <div className="board-feed-toolbar">
          {loading ? (
            <span className="count-skeleton" aria-hidden="true" />
          ) : (
            <h2>Всего идей: {total}</h2>
          )}
          <label className="board-sort-dropdown">
            <span aria-hidden="true">↑↓</span>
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
        ) : loading && !searchActive ? (
          <div className="feed-skeleton" role="status" aria-label="Загрузка">
            <i /><i /><i /><i />
          </div>
        ) : initiatives.length === 0 ? (
          <div className="board-state board-state--empty">
            <h3>Идей пока нет</h3>
            <p>
              {searchActive
                ? 'По вашему запросу ничего не найдено'
                : 'Будьте первым — предложите идею!'}
            </p>
          </div>
        ) : (
          <>
            <div className="post-list">
              {initiatives.map((initiative) => (
                <InitiativeCard
                  key={initiative.id}
                  initiative={initiative}
                  onOpen={handleOpenCard}
                />
              ))}
            </div>
            {nextCursor && (
              <div className="board-load-sentinel" aria-live="polite">
                {loadingMore && !error && (
                  <p className="board-load-more">Загрузка...</p>
                )}
                {error && (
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
      </div>

      {selectedInitiative && (
        <InitiativeDetail
          initiativeId={selectedInitiative.id}
          miniAppURL={miniAppURL}
          user={user}
          adminModeEnabled={adminModeEnabled}
          onClose={handleCloseDetail}
        />
      )}
    </>
  )
}
