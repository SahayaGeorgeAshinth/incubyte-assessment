import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import { saveSession } from '../auth/token'
import { AppRoutes } from '../App'
import { ToastProvider } from '../components/Toast'
import type { Booking, EventItem, User } from '../types'

export const DAY = 86_400_000

export function makeToken(expInMs = DAY): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp: Math.floor((Date.now() + expInMs) / 1000) })}.sig`
}

export const user: User = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'USER' }
export const admin: User = { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' }

export function signIn(u: User = user, token = makeToken()) {
  saveSession({ token, user: u })
}

let seq = 0
export function makeEvent(over: Partial<EventItem> = {}): EventItem {
  seq++
  return {
    id: `e${seq}`,
    code: `EV-${seq}`,
    name: `Event ${seq}`,
    venue: 'City Hall',
    category: 'CONCERT',
    dateTime: new Date(Date.now() + 7 * DAY).toISOString(),
    price: 500,
    seatsAvailable: 100,
    ...over,
  }
}

export function makeBooking(over: Partial<Booking> = {}): Booking {
  const event = over.event ?? makeEvent()
  seq++
  return {
    id: `b${seq}-abcdef12`,
    userId: 'u1',
    eventId: event.id,
    tickets: 2,
    totalPrice: event.price * 2,
    bookedAt: new Date().toISOString(),
    status: 'CONFIRMED',
    cancelledAt: null,
    event,
    ...over,
  }
}

type Handler = (req: { method: string; path: string; body: unknown; headers: Record<string, string> }) => { status?: number; body?: unknown } | undefined

/** Routes fetch calls by "METHOD /path" (query string ignored unless the key has one). Returns the spy. */
export function mockApi(routes: Record<string, Handler | { status?: number; body?: unknown }>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input))
    const path = url.pathname.replace(/^\/api/, '')
    const method = (init?.method ?? 'GET').toUpperCase()
    const headers = (init?.headers ?? {}) as Record<string, string>
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    const keyWithQuery = `${method} ${path}${url.search}`
    const route = routes[keyWithQuery] ?? routes[`${method} ${path}`]
    if (!route) return new Response(JSON.stringify({ error: `No mock for ${keyWithQuery}` }), { status: 599 })
    const res = typeof route === 'function' ? route({ method, path: path + url.search, body, headers }) ?? {} : route
    const status = res.status ?? 200
    return new Response(status === 204 ? null : JSON.stringify(res.body ?? null), { status, headers: { 'Content-Type': 'application/json' } })
  })
}

export function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}
