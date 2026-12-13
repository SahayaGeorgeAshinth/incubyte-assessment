import { describe, expect, it } from 'vitest'
import { googleCalendarUrl } from './calendar'
import { makeBooking, makeEvent } from '../test/utils'

const NOW = Date.parse('2027-01-01T00:00:00Z')
const params = (url: string | null) => {
  expect(url).not.toBeNull()
  const u = new URL(url!)
  return { origin: u.origin, path: u.pathname, q: u.searchParams }
}

describe('googleCalendarUrl', () => {
  it('opens a prefilled Google Calendar event that lasts two hours, in UTC', () => {
    const b = makeBooking({
      id: 'a1b2c3d4-0000-4000-8000-000000000000',
      tickets: 3,
      totalPrice: 1500,
      event: makeEvent({ name: 'Rock Night', venue: 'City Hall', code: 'ROCK-1', dateTime: '2027-03-05T18:30:00.000Z' }),
    })
    const { origin, path, q } = params(googleCalendarUrl(b, NOW))
    expect(origin).toBe('https://calendar.google.com')
    expect(path).toBe('/calendar/render')
    expect(q.get('action')).toBe('TEMPLATE')
    expect(q.get('text')).toBe('Rock Night')
    expect(q.get('dates')).toBe('20270305T183000Z/20270305T203000Z')
    expect(q.get('location')).toBe('City Hall')
    expect(q.get('details')).toBe('3 tickets for ROCK-1, total 1500.00. Booking ref A1B2C3D4.')
  })

  it('says "ticket" for a single ticket and keeps paise in the total', () => {
    const b = makeBooking({ tickets: 1, totalPrice: 499.5, event: makeEvent({ code: 'ONE-1', dateTime: '2027-03-05T18:30:00Z' }) })
    expect(params(googleCalendarUrl(b, NOW)).q.get('details')).toMatch(/^1 ticket for ONE-1, total 499\.50\./)
  })

  it('rolls the end time over midnight and the new year', () => {
    const b = makeBooking({ event: makeEvent({ dateTime: '2027-12-31T23:30:00Z' }) })
    expect(params(googleCalendarUrl(b, NOW)).q.get('dates')).toBe('20271231T233000Z/20280101T013000Z')
  })

  it('converts an event time with an offset to UTC', () => {
    const b = makeBooking({ event: makeEvent({ dateTime: '2027-03-05T20:00:00+05:30' }) })
    expect(params(googleCalendarUrl(b, NOW)).q.get('dates')).toBe('20270305T143000Z/20270305T163000Z')
  })

  it('keeps names and venues with URL-special characters, unicode and newlines intact', () => {
    const name = 'R&B / Soul? #1 100% Live — Café ☕'
    const venue = 'Hall A & B\nGate 3, Chennai'
    const b = makeBooking({ event: makeEvent({ name, venue, dateTime: '2027-03-05T18:30:00Z' }) })
    const url = googleCalendarUrl(b, NOW)!
    const { q } = params(url)
    expect(q.get('text')).toBe(name)
    expect(q.get('location')).toBe(venue)
    expect(q.getAll('action')).toEqual(['TEMPLATE'])
    expect(url).not.toMatch(/[\s#]/)
  })

  it('is not offered for cancelled bookings', () => {
    const b = makeBooking({ status: 'CANCELLED', cancelledAt: '2026-12-01T00:00:00Z', event: makeEvent({ dateTime: '2027-03-05T18:30:00Z' }) })
    expect(googleCalendarUrl(b, NOW)).toBeNull()
  })

  it('is not offered once the event has started', () => {
    const b = makeBooking({ event: makeEvent({ dateTime: '2026-12-31T23:59:59Z' }) })
    expect(googleCalendarUrl(b, NOW)).toBeNull()
  })

  it('is not offered when the event date cannot be read', () => {
    expect(googleCalendarUrl(makeBooking({ event: makeEvent({ dateTime: 'not a date' }) }), NOW)).toBeNull()
    expect(googleCalendarUrl(makeBooking({ event: makeEvent({ dateTime: '' }) }), NOW)).toBeNull()
  })

  it('still builds a link when the total is missing or not a number', () => {
    const b = makeBooking({ totalPrice: Number.NaN, event: makeEvent({ code: 'X-1', dateTime: '2027-03-05T18:30:00Z' }) })
    expect(params(googleCalendarUrl(b, NOW)).q.get('details')).toBe(`2 tickets for X-1. Booking ref ${b.id.slice(0, 8).toUpperCase()}.`)
  })
})
