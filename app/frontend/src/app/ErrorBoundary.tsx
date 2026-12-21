import { useState, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  title: string
  message: string
  children: ReactNode
}

export function AppErrorBoundary({ title, message, children }: ErrorBoundaryProps) {
  const [hasError, setHasError] = useState(false)

  if (hasError) {
    return (
      <main style={{ padding: '20px', textAlign: 'center' }}>
        <h2>{title}</h2>
        <p>{message}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Перезагрузить
        </button>
      </main>
    )
  }

  return (
    <ErrorBoundaryFallback setHasError={setHasError}>
      {children}
    </ErrorBoundaryFallback>
  )
}

function ErrorBoundaryFallback({
  setHasError,
  children,
}: {
  setHasError: (v: boolean) => void
  children: ReactNode
}) {
  try {
    return <>{children}</>
  } catch {
    setHasError(true)
    return null
  }
}
