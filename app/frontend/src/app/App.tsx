import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { HashRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import type { AuthResponse } from '../supabase/types'
import { AppErrorBoundary } from './ErrorBoundary'
import { Main } from './Main'
import { InitiativeDetail } from '../features/board/InitiativeDetail'
import { InitiativeWizard } from '../features/board/InitiativeWizard'
import { ProfilePage } from '../features/profile/ProfilePage'
import { parseDeepLink, getStartParam, applyTelegramTheme, applyMaxTheme } from '../platform/platformBridge'

function InitiativeDetailRoute({
  miniAppURL,
  user,
}: {
  miniAppURL: string
  user: AuthResponse
  isAdmin: boolean
}) {
  const { id } = useParams<{ id: string }>()
  if (!id) return null
  return (
    <InitiativeDetail
      initiativeId={parseInt(id, 10)}
      miniAppURL={miniAppURL}
      user={user}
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
    // Применяем тему из Telegram SDK
    applyTelegramTheme()
    // MAX UI рендерит свой контейнер поверх body — ставим фон на body
    applyMaxTheme()

    const stored = localStorage.getItem('idea100_onboarded')
    if (stored === '1') {
      setShowWelcome(false)
    }
  }, [])

  const handleDone = useCallback(() => {
    localStorage.setItem('idea100_onboarded', '1')
    setShowWelcome(false)
  }, [])

  // Обработка диплинков при загрузке
  useEffect(() => {
    const startParam = getStartParam()
    const initiativeId = parseDeepLink(startParam)
    if (initiativeId) {
      window.location.hash = `post/${initiativeId}`
    }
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
              <InitiativeDetailRoute
                miniAppURL={mini_app_url}
                user={session}
                isAdmin={is_admin}
              />
            }
          />
            <Route
              path="/create"
              element={
                <InitiativeWizard
                  user={session}
                  onClose={() => window.location.hash = ''}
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
