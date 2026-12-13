import { download, request } from './client'
import type { AdminStats, AttendeeList, AuthResponse, Booking, CheckInResponse, EventCancellation, EventFilters, EventInput, EventItem, ForgotPasswordResult, PromoCode, PromoCodeInput, PromoQuote, TicketLookup, User, WaitlistEntry, WaitlistPlace } from '../types'

export const authApi = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }),
  register: (name: string, email: string, password: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: { name, email, password } }),
  forgotPassword: (email: string) =>
    request<ForgotPasswordResult>('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token: string, password: string) =>
    request<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, password } }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<AuthResponse>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  me: (signal?: AbortSignal) => request<{ user: User }>('/auth/me', { signal }),
}

export function buildSearchQuery(filters: EventFilters): string {
  const params = new URLSearchParams()
  for (const [key, raw] of Object.entries(filters)) {
    if (raw === undefined || raw === null || raw === false) continue
    const value = typeof raw === 'string' ? raw.trim() : String(raw)
    if (value === '') continue
    params.set(key, value)
  }
  return params.toString()
}

export const eventsApi = {
  list: (signal?: AbortSignal) => request<EventItem[]>('/events', { signal }),
  search: (filters: EventFilters, signal?: AbortSignal) => {
    const q = buildSearchQuery(filters)
    return q ? request<EventItem[]>(`/events/search?${q}`, { signal }) : request<EventItem[]>('/events', { signal })
  },
  get: (id: string, signal?: AbortSignal) => request<EventItem>(`/events/${encodeURIComponent(id)}`, { signal }),
  create: (input: EventInput) => request<EventItem>('/events', { method: 'POST', body: input }),
  update: (id: string, input: Partial<EventInput>) =>
    request<EventItem>(`/events/${encodeURIComponent(id)}`, { method: 'PUT', body: input }),
  remove: (id: string) => request<void>(`/events/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addSeats: (id: string, seats: number) =>
    request<EventItem>(`/events/${encodeURIComponent(id)}/add-seats`, { method: 'POST', body: { seats } }),
  /** What a promo code would take off, without using it. */
  promoCheck: (id: string, code: string, tickets: number) =>
    request<PromoQuote>(`/events/${encodeURIComponent(id)}/promo-check`, { method: 'POST', body: { code, tickets } }),
  /** Organiser cancels the event: its bookings are cancelled and guests are told. */
  cancel: (id: string, reason?: string) =>
    request<EventCancellation>(`/events/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: reason?.trim() ? { reason: reason.trim() } : {} }),
  /** The key makes a retried request safe: the server books once and replays the result. */
  book: (id: string, tickets: number, idempotencyKey?: string, promoCode?: string) =>
    request<Booking>(`/events/${encodeURIComponent(id)}/book`, {
      method: 'POST',
      body: promoCode ? { tickets, promoCode } : { tickets },
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    }),
}

export const bookingsApi = {
  mine: (signal?: AbortSignal) => request<Booking[]>('/bookings/me', { signal }),
  cancel: (id: string) => request<Booking>(`/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  calendar: (id: string) => download(`/bookings/${encodeURIComponent(id)}/calendar.ics`),
}

export const waitlistApi = {
  mine: (signal?: AbortSignal) => request<WaitlistEntry[]>('/waitlist/me', { signal }),
  join: (eventId: string) => request<WaitlistPlace>(`/events/${encodeURIComponent(eventId)}/waitlist`, { method: 'POST' }),
  leave: (eventId: string) => request<void>(`/events/${encodeURIComponent(eventId)}/waitlist`, { method: 'DELETE' }),
}

export const adminApi = {
  promoCodes: (signal?: AbortSignal) => request<PromoCode[]>('/admin/promo-codes', { signal }),
  createPromoCode: (input: PromoCodeInput) => request<PromoCode>('/admin/promo-codes', { method: 'POST', body: input }),
  deactivatePromoCode: (id: string) =>
    request<PromoCode>(`/admin/promo-codes/${encodeURIComponent(id)}/deactivate`, { method: 'POST' }),
  stats: (signal?: AbortSignal) => request<AdminStats>('/admin/stats', { signal }),
  emailCheck: (to?: string) =>
    request<{ sent: true; to: string }>('/admin/email-check', { method: 'POST', body: to ? { to } : {} }),
  attendees: (eventId: string, signal?: AbortSignal) =>
    request<AttendeeList>(`/admin/events/${encodeURIComponent(eventId)}/attendees`, { signal }),
  attendeesCsv: (eventId: string) => download(`/admin/events/${encodeURIComponent(eventId)}/attendees?format=csv`),
  ticket: (bookingId: string, signal?: AbortSignal) =>
    request<TicketLookup>(`/admin/tickets/${encodeURIComponent(bookingId)}`, { signal }),
  checkIn: (eventId: string, code: string) =>
    request<CheckInResponse>(`/admin/events/${encodeURIComponent(eventId)}/check-in`, { method: 'POST', body: { code } }),
  undoCheckIn: (eventId: string, bookingId: string) =>
    request<CheckInResponse>(
      `/admin/events/${encodeURIComponent(eventId)}/check-in/${encodeURIComponent(bookingId)}`,
      { method: 'DELETE' },
    ),
}
