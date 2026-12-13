import type { Booking, EventItem } from '../types'

/** Server rule: one booking can hold at most this many tickets. */
export const MAX_TICKETS_PER_BOOKING = 10
export const LOW_SEATS_THRESHOLD = 10

export type EventAvailability = 'cancelled' | 'started' | 'sold-out' | 'low' | 'available'

export function hasStarted(event: Pick<EventItem, 'dateTime'>, now: number = Date.now()): boolean {
  const t = new Date(event.dateTime).getTime()
  // An unparseable date is treated as not bookable rather than silently bookable.
  return Number.isNaN(t) || t <= now
}

export function availability(event: EventItem, now: number = Date.now()): EventAvailability {
  if (event.cancelledAt) return 'cancelled'
  if (hasStarted(event, now)) return 'started'
  if (event.seatsAvailable <= 0) return 'sold-out'
  if (event.seatsAvailable <= LOW_SEATS_THRESHOLD) return 'low'
  return 'available'
}

export function canBook(event: EventItem, now: number = Date.now()): boolean {
  const a = availability(event, now)
  return a === 'available' || a === 'low'
}

export function maxTicketsFor(event: EventItem): number {
  return Math.max(0, Math.min(event.seatsAvailable, MAX_TICKETS_PER_BOOKING))
}

/** Returns an error message, or null when the ticket count is valid for this event. */
export function validateTickets(raw: string | number, event: EventItem, now: number = Date.now()): string | null {
  if (event.cancelledAt) return 'This event has been cancelled.'
  if (hasStarted(event, now)) return 'This event has already started.'
  if (event.seatsAvailable <= 0) return 'This event is sold out.'
  const str = String(raw).trim()
  if (str === '') return 'Enter how many tickets you want.'
  if (!/^\d+$/.test(str)) return 'Tickets must be a whole number.'
  const n = Number(str)
  if (n < 1) return 'Book at least 1 ticket.'
  if (n > event.seatsAvailable) return `Only ${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'} left.`
  if (n > MAX_TICKETS_PER_BOOKING) return `You can book up to ${MAX_TICKETS_PER_BOOKING} tickets at a time.`
  return null
}

export function canCancel(booking: Booking, now: number = Date.now()): boolean {
  return booking.status === 'CONFIRMED' && !booking.checkedInAt && !hasStarted(booking.event, now)
}

/** Rounds to 2dp the same way the server stores money. */
export function totalFor(price: number, tickets: number): number {
  return Math.round(price * tickets * 100) / 100
}

/** What a percentage takes off, rounded to the paisa as the server does (it has the final word). */
export function discountFor(price: number, tickets: number, percentOff: number): number {
  return Math.round(price * tickets * percentOff + 1e-6) / 100
}
