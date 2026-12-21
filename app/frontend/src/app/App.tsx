import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { HashRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import type { AuthResponse } from '../supabase/types'
import { AppErrorBoundary } from './ErrorBoundary'
import { Main } from './Main'
import { PostDetail } from '../features/board/PostDetail'
import { PostWizard } from '../features/board/PostWizard'
import { ProfilePage } from '../features/profile/ProfilePage'

function PostDetailRoute({
  miniAppURL,
  user,
  isAdmin,
}: {
  miniAppURL: string
  user: AuthResponse
  isAdmin: boolean
}) {
  const { id } = useParams<{ id: string }>()
  if (!id) return null
  return (
    <PostDetail
      postId={id}
      miniAppURL={miniAppURL}
      user={user}
      adminModeEnabled={isAdmin}
      onClose={() => window.location.hash = ''}
    />
  )
}

const Onboarding = lazy(() =>
  import('../features/onboarding/Onboarding').then((m) => ({
    default: m.Onboarding,
  })),
)

export function App({ session }: { session: AuthResponse }) {
  const { mini_app_url, is_admin } = session
  const [showWelcome, setShowWelcome] = useState<boolean | null>(true)

  useEffect(() => {
    const stored = localStorage.getItem('idea100_onboarded')
    if (stored === '1') {
      setShowWelcome(false)
    }
  }, [])

  const handleDone = useCallback(() => {
    localStorage.setItem('idea100_onboarded', '1')
    setShowWelcome(false)
  }, [])

  // Если онбординг ещё не пройден
  if (showWelcome === true) {
    return (
      <Suspense fallback={null}>
        <Onboarding onDone={handleDone} />
      </Suspense>
    )
  }

  return (
    <HashRouter>
      <AppErrorBoundary title="Ошибка" message="Не удалось загрузить приложение">
        <Routes>
          <Route
            path="/"
            element={
              <Main
                user={session}
                miniAppURL={mini_app_url}
                isAdmin={is_admin}
              />
            }
          />
          <Route
            path="/post/:id"
            element={
              <PostDetailRoute
                miniAppURL={mini_app_url}
                user={session}
                isAdmin={is_admin}
              />
            }
          />
          <Route
            path="/create"
            element={
              <PostWizard
                user={session}
                onClose={() => window.location.hash = ''}
                onCreated={() => window.location.hash = ''}
              />
            }
          />
          <Route
            path="/profile"
            element={
              <ProfilePage
                user={session}
                miniAppURL={mini_app_url}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppErrorBoundary>
    </HashRouter>
  )
}
