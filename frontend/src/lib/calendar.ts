import type { Booking } from '../types'
import { hasStarted } from './events'

/** Events have no end time, so calendar entries last two hours, matching the server's .ics download. */
export const CALENDAR_EVENT_MS = 2 * 60 * 60 * 1000
const GOOGLE_CALENDAR = 'https://calendar.google.com/calendar/render'

/** 2027-03-05T18:30:00.000Z -> 20270305T183000Z */
const basicUtc = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')

/** The short booking reference shown on My bookings. */
export const bookingRef = (id: string) => id.slice(0, 8).toUpperCase()

/**
 * A link that opens Google Calendar with the booking prefilled, or null when
 * there is nothing worth adding: a cancelled booking, a started event or an unreadable date.
 */
export function googleCalendarUrl(booking: Booking, now: number = Date.now()): string | null {
  const { event } = booking
  if (booking.status !== 'CONFIRMED' || !event) return null
  const start = new Date(event.dateTime).getTime()
  if (Number.isNaN(start) || hasStarted(event, now)) return null

  const tickets = `${booking.tickets} ticket${booking.tickets === 1 ? '' : 's'} for ${event.code}`
  const total = Number.isFinite(booking.totalPrice) ? `, total ${booking.totalPrice.toFixed(2)}` : ''
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.name,
    dates: `${basicUtc(start)}/${basicUtc(start + CALENDAR_EVENT_MS)}`,
    location: event.venue,
    details: `${tickets}${total}. Booking ref ${bookingRef(booking.id)}.`,
  })
  return `${GOOGLE_CALENDAR}?${params.toString()}`
}
