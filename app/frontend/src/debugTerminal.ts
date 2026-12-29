const MAX_LOGS = 15
let logCount = 0

function getTimestamp(): string {
  return new Date().toLocaleTimeString('ru-RU', { hour12: false })
}

function addLog(level: string, message: string) {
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

// Patch console to capture errors in terminal
const origError = console.error
const origWarn = console.warn
console.error = function (...args: any[]) {
  const msg = args.map((a) => {
    if (typeof a === 'string') return a
    if (a instanceof Error) return `${a.message}${a.stack ? '\n' + a.stack : ''}`
    try { return JSON.stringify(a) } catch { return String(a) }
  }).join(' ')
  addLog('error', msg)
  origError.apply(console, args)
}
console.warn = function (...args: any[]) {
  const msg = args.map((a) => {
    if (typeof a === 'string') return a
    if (a instanceof Error) return `${a.message}${a.stack ? '\n' + a.stack : ''}`
    try { return JSON.stringify(a) } catch { return String(a) }
  }).join(' ')
  addLog('warn', msg)
  origWarn.apply(console, args)
}

// Expose globally
;(window as any).__debugTerminal_addLog = addLog

export { addLog }
