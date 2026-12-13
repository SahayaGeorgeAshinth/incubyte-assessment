import { describe, expect, it } from 'vitest'
import {
  availability,
  canBook,
  canCancel,
  changedFields,
  groupBookings,
  hasStarted,
  maxTicketsFor,
  totalFor,
  validateTickets,
} from './events'
import { DAY, makeBooking, makeEvent } from '../test/utils'

const now = Date.parse('2027-01-01T12:00:00Z')
const future = new Date(now + DAY).toISOString()
const past = new Date(now - 1).toISOString()

describe('event availability', () => {
  it('treats an event at or before now as started', () => {
    expect(hasStarted({ dateTime: past }, now)).toBe(true)
    expect(hasStarted({ dateTime: new Date(now).toISOString() }, now)).toBe(true)
    expect(hasStarted({ dateTime: future }, now)).toBe(false)
  })
  it('treats an unparseable date as not bookable', () => {
    expect(hasStarted({ dateTime: 'garbage' }, now)).toBe(true)
  })
  it('classifies started, sold out, low and available', () => {
    expect(availability(makeEvent({ dateTime: past, seatsAvailable: 50 }), now)).toBe('started')
    expect(availability(makeEvent({ dateTime: past, seatsAvailable: 0 }), now)).toBe('started')
    expect(availability(makeEvent({ dateTime: future, seatsAvailable: 0 }), now)).toBe('sold-out')
    expect(availability(makeEvent({ dateTime: future, seatsAvailable: 10 }), now)).toBe('low')
    expect(availability(makeEvent({ dateTime: future, seatsAvailable: 11 }), now)).toBe('available')
  })
  it('can book only available or low events', () => {
    expect(canBook(makeEvent({ dateTime: future, seatsAvailable: 1 }), now)).toBe(true)
    expect(canBook(makeEvent({ dateTime: future, seatsAvailable: 0 }), now)).toBe(false)
    expect(canBook(makeEvent({ dateTime: past }), now)).toBe(false)
  })
  it('caps tickets at seats left and the per-booking max', () => {
    expect(maxTicketsFor(makeEvent({ seatsAvailable: 3 }))).toBe(3)
    expect(maxTicketsFor(makeEvent({ seatsAvailable: 500 }))).toBe(10)
    expect(maxTicketsFor(makeEvent({ seatsAvailable: -2 }))).toBe(0)
  })
})

describe('validateTickets', () => {
  const ev = makeEvent({ dateTime: future, seatsAvailable: 4 })
  it.each([
    ['', 'Enter how many tickets you want.'],
    ['0', 'Book at least 1 ticket.'],
    ['-1', 'Tickets must be a whole number.'],
    ['1.5', 'Tickets must be a whole number.'],
    ['abc', 'Tickets must be a whole number.'],
    ['5', 'Only 4 seats left.'],
  ])('rejects %j', (input, msg) => {
    expect(validateTickets(input, ev, now)).toBe(msg)
  })
  it('accepts whole numbers within range, including padded strings', () => {
    expect(validateTickets('4', ev, now)).toBeNull()
    expect(validateTickets(' 2 ', ev, now)).toBeNull()
    expect(validateTickets(1, ev, now)).toBeNull()
  })
  it('enforces the per-booking max', () => {
    expect(validateTickets('11', makeEvent({ dateTime: future, seatsAvailable: 100 }), now)).toMatch(/up to 10/)
  })
  it('uses singular wording for one seat', () => {
    expect(validateTickets('2', makeEvent({ dateTime: future, seatsAvailable: 1 }), now)).toBe('Only 1 seat left.')
  })
  it('rejects sold-out and started events whatever the count', () => {
    expect(validateTickets('1', makeEvent({ dateTime: future, seatsAvailable: 0 }), now)).toMatch(/sold out/)
    expect(validateTickets('1', makeEvent({ dateTime: past }), now)).toMatch(/already started/)
  })
})

describe('cancellation and totals', () => {
  it('allows cancelling only confirmed bookings for events not started', () => {
    expect(canCancel(makeBooking({ event: makeEvent({ dateTime: future }) }), now)).toBe(true)
    expect(canCancel(makeBooking({ status: 'CANCELLED', event: makeEvent({ dateTime: future }) }), now)).toBe(false)
    expect(canCancel(makeBooking({ event: makeEvent({ dateTime: past }) }), now)).toBe(false)
  })
  it('rounds totals to 2 decimals without float noise', () => {
    expect(totalFor(0.1, 3)).toBe(0.3)
    expect(totalFor(19.99, 3)).toBe(59.97)
    expect(totalFor(0, 5)).toBe(0)
  })
})

describe('groupBookings', () => {
  it('splits bookings into upcoming (soonest first), past and cancelled', () => {
    const later = makeBooking({ event: makeEvent({ dateTime: new Date(now + 3 * DAY).toISOString() }) })
    const sooner = makeBooking({ event: makeEvent({ dateTime: new Date(now + DAY).toISOString() }) })
    const past = makeBooking({ event: makeEvent({ dateTime: new Date(now - DAY).toISOString() }) })
    const cancelled = makeBooking({ status: 'CANCELLED', event: makeEvent({ dateTime: new Date(now + 2 * DAY).toISOString() }) })

    const groups = groupBookings([later, past, cancelled, sooner], now)

    expect(groups.upcoming).toEqual([sooner, later])
    expect(groups.past).toEqual([past])
    expect(groups.cancelled).toEqual([cancelled])
  })
})

describe('changedFields', () => {
  it('returns only the fields the admin changed', () => {
    const original = makeEvent({ name: 'Jazz', price: 500, seatsAvailable: 100 })
    const next = {
      code: original.code,
      name: 'Jazz Night',
      venue: original.venue,
      category: original.category,
      dateTime: original.dateTime,
      price: 600,
      seatsAvailable: 100,
    }

    expect(changedFields(original, next)).toEqual({ name: 'Jazz Night', price: 600 })
  })

  it('ignores a date that only differs below the minute the form can show', () => {
    const original = makeEvent({ dateTime: '2027-03-01T10:00:00.000Z' })
    const next = { ...original, dateTime: '2027-03-01T10:00:30.000Z' }

    expect(changedFields(original, next)).toEqual({})
  })
})
