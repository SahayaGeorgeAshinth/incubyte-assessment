import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi } from '../api'
import { configureClient } from '../api/client'
import type { User } from '../types'
import { clearSession, loadSession, saveSession, SESSION_KEY, tokenExpiry, type StoredSession } from './token'

interface AuthState {
  user: User | null
  token: string | null
  isAdmin: boolean
  /** Set when the session ended on its own (expired or revoked), so the login page can explain why. */
  sessionEnded: boolean
  login: (email: string, password: string) => Promise<User>
  register: (name: string, email: string, password: string) => Promise<User>
  logout: () => void
  /** Changes the password; the server signs out other sessions and returns a fresh token for this one. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(() => loadSession())
  const [sessionEnded, setSessionEnded] = useState(false)

  const end = useCallback((expired: boolean) => {
    clearSession()
    setSession(null)
    setSessionEnded(expired)
  }, [])

  // Configure during the first render (not in an effect) so children's effects already send the token:
  // child effects run before parent effects.
  // The token is read from storage on every call so it is never stale.
  useState(() => configureClient({ getToken: () => loadSession()?.token ?? null, onUnauthorized: () => end(true) }))

  // Log out exactly when the token expires instead of waiting for a failing request.
  useEffect(() => {
    if (!session) return
    const exp = tokenExpiry(session.token)
    if (exp === null) return
    const ms = exp - Date.now()
    if (ms <= 0) {
      end(true)
      return
    }
    const id = window.setTimeout(() => end(true), Math.min(ms, 2_147_483_647))
    return () => window.clearTimeout(id)
  }, [session, end])

  // Refresh the user (role may have changed) once on load; a 401 ends the session via the client hook.
  useEffect(() => {
    if (!loadSession()) return
    const ctrl = new AbortController()
    authApi
      .me(ctrl.signal)
      .then(({ user }) => {
        setSession((s) => {
          if (!s) return s
          const next = { ...s, user }
          saveSession(next)
          return next
        })
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [])

  // Keep tabs in sync: logging out in one tab logs out the others.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SESSION_KEY) return
      setSession(loadSession())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const accept = useCallback((s: StoredSession) => {
    saveSession(s)
    setSession(s)
    setSessionEnded(false)
    return s.user
  }, [])

  const login = useCallback(
    async (email: string, password: string) => accept(await authApi.login(email.trim().toLowerCase(), password)),
    [accept],
  )
  const register = useCallback(
    async (name: string, email: string, password: string) =>
      accept(await authApi.register(name.trim(), email.trim().toLowerCase(), password)),
    [accept],
  )
  const logout = useCallback(() => end(false), [end])
  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      accept(await authApi.changePassword(currentPassword, newPassword))
    },
    [accept],
  )

  const value = useMemo<AuthState>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAdmin: session?.user.role === 'ADMIN',
      sessionEnded,
      login,
      register,
      logout,
      changePassword,
    }),
    [session, sessionEnded, login, register, logout, changePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
