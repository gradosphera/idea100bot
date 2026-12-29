import { useEffect, useRef, useState } from 'react'

interface LogEntry {
  time: string
  level: 'info' | 'warn' | 'error' | 'step'
  message: string
}

const MAX_LOG_ENTRIES = 15

function getTimestamp(): string {
  return new Date().toLocaleTimeString('ru-RU', { hour12: false })
}

export function DebugTerminal() {
  const [logEntries, setLogEntries] = useState<LogEntry[]>([])
  const terminalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight
    }
  }, [logEntries])

  const addLog = (level: LogEntry['level'], message: string) => {
    const entry: LogEntry = { time: getTimestamp(), level, message }
    setLogEntries((prev) => {
      const next = [...prev, entry]
      if (next.length > MAX_LOG_ENTRIES) {
        return next.slice(next.length - MAX_LOG_ENTRIES)
      }
      return next
    })
  }

  return (
    <div className="debug-terminal">
      <div className="debug-terminal__header">
        <span className="debug-terminal__title">Debug</span>
        <span className="debug-terminal__count">{logEntries.length}</span>
      </div>
      <div className="debug-terminal__body" ref={terminalRef}>
        {logEntries.map((entry, i) => (
          <div
            key={i}
            className={`debug-terminal__entry debug-terminal__entry--${entry.level}`}
          >
            <span className="debug-terminal__time">[{entry.time}]</span>
            {entry.level === 'step' && (
              <span className="debug-terminal__prefix">▶ </span>
            )}
            <span className="debug-terminal__message">{entry.message}</span>
          </div>
        ))}
      </div>
      {/* Expose addLog on window for external debugging */}
      {typeof window !== 'undefined' && (
        (window as any).__debugTerminal_addLog = addLog
      )}
    </div>
  )
}
