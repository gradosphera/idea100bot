import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AuthResponse } from '../supabase/types'
import { Avatar } from '../components/Avatar'
import { BottomNav, type NavItem } from '../components/BottomNav'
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

  const tabs = useMemo<NavItem[]>(
    () => [{ id: 'board', label: 'MTONGA' }],
    [],
  )
  const profile = useMemo<NavItem>(
    () => ({
      id: 'profile',
      label: 'Профиль',
      icon: (
        <Avatar
          name={user.first_name}
          photoURL={user.photo_url ?? undefined}
          path={user.username ? `/avatars/${user.username}` : undefined}
          className="bottomnav__avatar"
        />
      ),
    }),
    [user.first_name, user.photo_url, user.username],
  )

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

      <BottomNav
        tabs={tabs}
        profile={profile}
        active={tab}
        onSelect={(id) => {
          if (id === 'profile') experimentalFeatures.registerProfileTap()
          else experimentalFeatures.resetProfileTaps()
          setTab(id as TabId)
        }}
      />
    </div>
  )
}
