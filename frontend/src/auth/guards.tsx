import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function RequireAuth() {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

export function RequireAdmin() {
  const { user, isAdmin } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!isAdmin) return <Navigate to="/" replace />
  return <Outlet />
}

export function GuestOnly() {
  const { user } = useAuth()
  const location = useLocation()
  // Signing in re-renders this guard first, so it owns the "go back where you were" redirect.
  if (user) return <Navigate to={safeRedirect((location.state as { from?: unknown } | null)?.from)} replace />
  return <Outlet />
}

/** Only allow same-app relative redirects, to avoid open redirects via ?from=. */
export function safeRedirect(from: unknown): string {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/'
  if (from.startsWith('/login') || from.startsWith('/register')) return '/'
  return from
}
