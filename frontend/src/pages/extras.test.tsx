import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { admin, makeBooking, makeEvent, mockApi, renderApp, signIn, user } from '../test/utils'

const me = { 'GET /auth/me': { body: { user } } }
const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

describe('duplicate-proof booking', () => {
  it('sends one Idempotency-Key per booking attempt and reuses it when the user retries', async () => {
    signIn()
    const ev = makeEvent({ name: 'Jazz Night', seatsAvailable: 5 })
    const keys: string[] = []
    let attempt = 0
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      [`POST /events/${ev.id}/book`]: ({ headers }) => {
        keys.push(headers['Idempotency-Key'])
        attempt++
        return attempt === 1 ? { status: 503, body: { error: 'Service unavailable' } } : { status: 201, body: makeBooking({ event: ev, tickets: 1 }) }
      },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Book tickets for Jazz Night' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Service unavailable')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
    expect(await screen.findByText('Booked 1 ticket for Jazz Night.')).toBeInTheDocument()
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^[A-Za-z0-9_.:-]{1,100}$/)
    expect(keys[1]).toBe(keys[0])
  })

  it('uses a fresh key when the quantity changes, because that is a different request', async () => {
    signIn()
    const ev = makeEvent({ name: 'Jazz Night', seatsAvailable: 5 })
    const keys: string[] = []
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      [`POST /events/${ev.id}/book`]: ({ headers }) => {
        keys.push(headers['Idempotency-Key'])
        return { status: 503, body: { error: 'Service unavailable' } }
      },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Book tickets for Jazz Night' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
    await within(dialog).findByRole('alert')
    await userEvent.click(within(dialog).getByRole('button', { name: 'More tickets' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
    await waitFor(() => expect(keys).toHaveLength(2))
    expect(keys[1]).not.toBe(keys[0])
  })
})

describe('add to calendar', () => {
  it('downloads a confirmed booking as an .ics file', async () => {
    signIn()
    const b = makeBooking({ event: makeEvent({ name: 'Future Fest', code: 'FF-1' }) })
    const createObjectURL = vi.fn(() => 'blob:calendar')
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download)
    })
    let requested = false
    mockApi({
      ...me,
      'GET /bookings/me': { body: [b] },
      [`GET /bookings/${b.id}/calendar.ics`]: () => {
        requested = true
        return { body: 'BEGIN:VCALENDAR' }
      },
    })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Add Future Fest to calendar' }))
    await waitFor(() => expect(clicks).toEqual(['tickethive-FF-1.ics']))
    expect(requested).toBe(true)
    expect(createObjectURL).toHaveBeenCalledOnce()
  })

  it('reports a failed download', async () => {
    signIn()
    const b = makeBooking({ event: makeEvent({ name: 'Future Fest' }) })
    mockApi({
      ...me,
      'GET /bookings/me': { body: [b] },
      [`GET /bookings/${b.id}/calendar.ics`]: { status: 404, body: { error: 'Booking not found' } },
    })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Add Future Fest to calendar' }))
    expect(await screen.findByText('Booking not found')).toBeInTheDocument()
  })

  it('is not offered for cancelled bookings', async () => {
    signIn()
    const b = makeBooking({ status: 'CANCELLED', cancelledAt: new Date().toISOString(), event: makeEvent({ name: 'Changed Mind' }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('tab', { name: /Cancelled/ }))
    expect(screen.getByText('Changed Mind')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /to calendar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Google Calendar/ })).not.toBeInTheDocument()
  })
})

describe('add to Google Calendar', () => {
  it('links an upcoming booking to a prefilled Google Calendar event in a new tab', async () => {
    signIn()
    const b = makeBooking({ event: makeEvent({ name: 'Future Fest', venue: 'Expo Grounds' }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] } })
    renderApp('/bookings')
    const link = await screen.findByRole('link', { name: 'Add Future Fest to Google Calendar' })
    const url = new URL(link.getAttribute('href')!)
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(url.searchParams.get('text')).toBe('Future Fest')
    expect(url.searchParams.get('location')).toBe('Expo Grounds')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')?.split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
    expect(screen.getByRole('button', { name: 'Add Future Fest to calendar' })).toBeInTheDocument()
  })

  it('is not offered for a booking whose event has already happened', async () => {
    signIn()
    const b = makeBooking({ event: makeEvent({ name: 'Old Gig', dateTime: new Date(Date.now() - 86_400_000).toISOString() }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('tab', { name: /Past/ }))
    expect(await screen.findByText('Old Gig')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Google Calendar/ })).not.toBeInTheDocument()
  })
})

describe('attendee list', () => {
  it('shows who is coming to an event, with the ticket total', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Rock Night' })
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`GET /admin/events/${ev.id}/attendees`]: {
        body: {
          event: { id: ev.id, code: ev.code, name: ev.name, dateTime: ev.dateTime },
          totalTickets: 3,
          attendees: [
            { bookingId: 'b1', name: 'Asha Rao', email: 'asha@example.com', tickets: 2, bookedAt: new Date().toISOString() },
            { bookingId: 'b2', name: 'Ben Ode', email: 'ben@example.com', tickets: 1, bookedAt: new Date().toISOString() },
          ],
        },
      },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Attendees for Rock Night' }))
    const dialog = await screen.findByRole('dialog', { name: 'Attendees: Rock Night' })
    expect(await within(dialog).findByText('asha@example.com')).toBeInTheDocument()
    expect(within(dialog).getByText('Ben Ode')).toBeInTheDocument()
    expect(within(dialog).getByText('3 tickets across 2 bookings')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Download CSV' })).toBeEnabled()
  })

  it('shows an empty state when nobody has booked', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Quiet Night' })
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`GET /admin/events/${ev.id}/attendees`]: {
        body: { event: { id: ev.id, code: ev.code, name: ev.name, dateTime: ev.dateTime }, totalTickets: 0, attendees: [] },
      },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Attendees for Quiet Night' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('No confirmed bookings yet.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Download CSV' })).toBeDisabled()
  })
})
