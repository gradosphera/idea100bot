const MAX_LOGS = 15
let logCount = 0
let collapsed = false

function getTimestamp(): string {
  return new Date().toLocaleTimeString('ru-RU', { hour12: false })
}

function addLog(level: string, message: string) {
  // Only show when ?debug is present
  if (!new URLSearchParams(window.location.search).has('debug')) return

  const body = document.getElementById('debug-terminal-body')
  const countEl = document.getElementById('debug-terminal-count')
  const terminal = document.getElementById('debug-terminal')
  if (!body) return

  logCount++
  if (logCount > MAX_LOGS) {
    const first = body.firstChild
    if (first) body.removeChild(first)
  }

  const entry = document.createElement('div')
  entry.className = `debug-entry debug-entry--${level}`

  const time = document.createElement('span')
  time.className = 'debug-time'
  time.textContent = `[${getTimestamp()}]`
  entry.appendChild(time)

  if (level === 'step') {
    const prefix = document.createElement('span')
    prefix.className = 'debug-prefix'
    prefix.textContent = '▶ '
    entry.appendChild(prefix)
  }

  const msg = document.createElement('span')
  msg.className = 'debug-msg'
  msg.textContent = message
  entry.appendChild(msg)

  body.appendChild(entry)

  // Show terminal
  if (terminal) {
    terminal.classList.add('visible')
  }

  // Update count
  if (countEl) {
    countEl.textContent = String(logCount)
  }

  // Auto-scroll
  body.scrollTop = body.scrollHeight
}

// Collapse button
document.addEventListener('DOMContentLoaded', () => {
  const collapseBtn = document.getElementById('debug-btn-collapse')
  if (collapseBtn) {
    collapseBtn.addEventListener('click', () => {
      const terminal = document.getElementById('debug-terminal')
      const body = document.getElementById('debug-terminal-body')
      if (!terminal || !body) return

      collapsed = !collapsed
      if (collapsed) {
        body.style.display = 'none'
        collapseBtn.textContent = '▲'
        collapseBtn.title = 'Развернуть'
      } else {
        body.style.display = ''
        collapseBtn.textContent = '▼'
        collapseBtn.title = 'Свернуть'
      }
    })
  }

  // Copy button
  const copyBtn = document.getElementById('debug-btn-copy')
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const body = document.getElementById('debug-terminal-body')
      if (!body) return

      const entries = body.querySelectorAll('.debug-entry')
      const text = Array.from(entries)
        .map((el) => {
          const time = el.querySelector('.debug-time')?.textContent || ''
          const msg = el.querySelector('.debug-msg')?.textContent || ''
          return `${time}${msg}`
        })
        .join('\n')

      navigator.clipboard.writeText(text).then(
        () => {
          copyBtn.textContent = '✓'
          setTimeout(() => { copyBtn.textContent = '📋' }, 1500)
        },
        () => {
          copyBtn.textContent = '✗'
          setTimeout(() => { copyBtn.textContent = '📋' }, 1500)
        },
      )
    })
  }
})

// Expose globally
;(window as any).__debugTerminal_addLog = addLog

export { addLog }
