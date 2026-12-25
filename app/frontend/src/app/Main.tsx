import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { AuthResponse } from '../supabase/types'
import { Avatar } from '../components/Avatar'
import { BoardWithDetail } from '../features/board/Board'
import { InitiativeWizard } from '../features/board/InitiativeWizard'
import { ProfilePage } from '../features/profile/ProfilePage'
import { useExperimentalFeatures } from './experimental-features'
import { haptic } from '../platform/platformBridge'

type TabId = 'board' | 'profile'

export function Main({
  user,
  miniAppURL,
  isAdmin,
}: {
  user: AuthResponse
  miniAppURL: string
  isAdmin: boolean
  initialStartParam?: string | undefined
}) {
  const experimentalFeatures = useExperimentalFeatures(user.user_id, isAdmin)
  const [tab, setTab] = useState<TabId>('board')
  const [creating, setCreating] = useState(false)
  const otherScreenRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (tab !== 'board' && otherScreenRef.current) {
      otherScreenRef.current.scrollTop = 0
    }
  }, [tab])

  const handleCreate = useCallback(() => {
    haptic.impact('light')
    setCreating(true)
  }, [])

  const handleCreated = useCallback(() => {
    setCreating(false)
    haptic.notification('success')
  }, [])

  return (
    <div className="app-shell">
      <div className="screen" hidden={tab !== 'board'}>
        <section className="screen__body">
          <BoardWithDetail
            active={tab === 'board'}
            user={user}
            miniAppURL={miniAppURL}
            adminModeEnabled={experimentalFeatures.adminModeEnabled}
            onCreate={handleCreate}
          />
        </section>
      </div>

      {creating && (
        <InitiativeWizard
          user={user}
          onClose={() => setCreating(false)}
          onCreated={handleCreated}
        />
      )}

      <div className="screen" hidden={tab === 'board'} ref={otherScreenRef}>
        <section className="screen__body">
          <ProfilePage
            user={user}
            miniAppURL={miniAppURL}
            isAdmin={isAdmin}
            experimentalFeaturesUnlocked={experimentalFeatures.unlocked}
            onStartGuideTour={() => {}}
          />
        </section>
      </div>

      <nav className="bottomnav" aria-label="Главная навигация">
        <div className="bottomnav__pill">
          <button
            className={`bottomnav__tab ${tab === 'board' ? 'bottomnav__tab--active' : ''}`}
            onClick={() => setTab('board')}
            type="button"
          >
            <span className="bottomnav__label">MTONGA</span>
          </button>
          <button
            className={`bottomnav__tab bottomnav__tab--profile ${tab === 'profile' ? 'bottomnav__tab--active' : ''}`}
            onClick={() => {
              haptic.selection()
              setTab('profile')
            }}
            type="button"
            aria-label="Профиль"
          >
            <span className="bottomnav__avatar">
              <Avatar
                name={user.first_name}
                photoURL={user.photo_url ?? undefined}
                className="bottomnav__avatar"
              />
            </span>
          </button>
        </div>
      </nav>
    </div>
  )
}
