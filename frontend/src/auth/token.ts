const KEY = 'tickethive.session'

export interface StoredSession { token: string; user: { id: string; name: string; email: string; role: 'USER' | 'ADMIN' } }

/** Reads the exp claim (seconds) from a JWT without verifying it; the server verifies. */
export function tokenExpiry(token: string): number | null {
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))
    const exp = (JSON.parse(json) as { exp?: unknown }).exp
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

export function isExpired(token: string, now: number = Date.now()): boolean {
  const exp = tokenExpiry(token)
  return exp !== null && exp <= now
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as StoredSession
    if (typeof s?.token !== 'string' || !s.user || typeof s.user.id !== 'string') return clear()
    if (isExpired(s.token)) return clear()
    return s
  } catch {
    return clear()
  }
}

export function saveSession(s: StoredSession) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function clearSession() {
  localStorage.removeItem(KEY)
}

function clear(): null {
  clearSession()
  return null
}

export const SESSION_KEY = KEY
