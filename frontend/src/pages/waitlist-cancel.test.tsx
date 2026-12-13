import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { availability } from '../lib/events'
import { admin, makeBooking, makeEvent, mockApi, renderApp, signIn, user } from '../test/utils'
import type { AdminStats, EventStats } from '../types'

const me = { 'GET /auth/me': { body: { user } } }
const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

describe('waitlist on the events page', () => {
  it('lets you join a sold-out event’s waitlist and leave it again', async () => {
    signIn()
    const ev = makeEvent({ name: 'Sold Show', seatsAvailable: 0 })
    const calls: string[] = []
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /waitlist/me': { body: [] },
      [`POST /events/${ev.id}/waitlist`]: () => {
        calls.push('join')
        return { status: 201, body: { eventId: ev.id, position: 4, joinedAt: new Date().toISOString() } }
      },
      [`DELETE /events/${ev.id}/waitlist`]: () => {
        calls.push('leave')
        return { status: 204 }
      },
    })
    renderApp('/')

    await userEvent.click(await screen.findByRole('button', { name: 'Join the waitlist for Sold Show' }))

    expect(await screen.findByText("You're on the waitlist for Sold Show. If seats free up, they go back on sale here.")).toBeInTheDocument()
    expect(screen.getByText('#4 on the waitlist')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Leave the waitlist for Sold Show' }))
    expect(await screen.findByRole('button', { name: 'Join the waitlist for Sold Show' })).toBeInTheDocument()
    expect(calls).toEqual(['join', 'leave'])
  })

  it('shows the place you already hold', async () => {
    signIn()
    const ev = makeEvent({ name: 'Sold Show', seatsAvailable: 0 })
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /waitlist/me': { body: [{ eventId: ev.id, position: 2, joinedAt: new Date().toISOString(), event: ev }] },
    })
    renderApp('/')
    expect(await screen.findByText('#2 on the waitlist')).toBeInTheDocument()
  })

  it('reports a refused join, such as seats having just freed up', async () => {
    signIn()
    const ev = makeEvent({ name: 'Sold Show', seatsAvailable: 0 })
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /waitlist/me': { body: [] },
      [`POST /events/${ev.id}/waitlist`]: { status: 409, body: { error: 'Seats are available, so you can book now' } },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Join the waitlist for Sold Show' }))
    expect(await screen.findByText('Seats are available, so you can book now')).toBeInTheDocument()
  })

  it('still lists events when the waitlist cannot be loaded', async () => {
    signIn()
    mockApi({ ...me, 'GET /events': { body: [makeEvent({ name: 'Jazz Night' })] }, 'GET /waitlist/me': { status: 500, body: { error: 'down' } } })
    renderApp('/')
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument()
    expect(screen.queryByText('down')).not.toBeInTheDocument()
  })

  it('marks an organiser-cancelled event as cancelled and not bookable', async () => {
    const ev = makeEvent({ name: 'Rain Fest', cancelledAt: new Date().toISOString() })
    expect(availability(ev)).toBe('cancelled')
    signIn()
    mockApi({ ...me, 'GET /events': { body: [ev] }, 'GET /waitlist/me': { body: [] } })
    renderApp('/')
    expect(await screen.findByRole('button', { name: 'Cancelled by the organiser: Rain Fest' })).toBeDisabled()
  })
})

describe('waitlist and organiser cancellations on my bookings', () => {
  it('lists your waitlist places and lets you leave one', async () => {
    signIn()
    const ev = makeEvent({ name: 'Sold Show', seatsAvailable: 0 })
    let left = false
    mockApi({
      ...me,
      'GET /bookings/me': { body: [] },
      'GET /waitlist/me': { body: [{ eventId: ev.id, position: 3, joinedAt: new Date().toISOString(), event: ev }] },
      [`DELETE /events/${ev.id}/waitlist`]: () => { left = true; return { status: 204 } },
    })
    renderApp('/bookings')
    const section = await screen.findByRole('region', { name: 'Waitlist' })
    expect(within(section).getByText('Sold Show')).toBeInTheDocument()
    expect(within(section).getByText('#3 in line')).toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Leave the waitlist for Sold Show' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Waitlist' })).not.toBeInTheDocument())
    expect(left).toBe(true)
  })

  it("explains a booking the organiser cancelled, with the organiser's reason", async () => {
    signIn()
    const b = makeBooking({
      status: 'CANCELLED',
      cancelledAt: new Date().toISOString(),
      event: makeEvent({ name: 'Rain Fest', cancelledAt: new Date().toISOString(), cancellationReason: 'Storm warning' }),
    })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] }, 'GET /waitlist/me': { body: [] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('tab', { name: /Cancelled/ }))
    expect(screen.getByText('Cancelled by the organiser: Storm warning')).toBeInTheDocument()
  })
})

describe('admin cancels an event', () => {
  it('asks for an optional reason, cancels and marks the row', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Rain Fest' })
    let sent: unknown
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`POST /events/${ev.id}/cancel`]: ({ body }) => {
        sent = body
        return {
          body: {
            event: { ...ev, cancelledAt: new Date().toISOString(), cancellationReason: 'Storm warning' },
            cancelledBookings: 2,
            releasedTickets: 5,
          },
        }
      },
    })
    renderApp('/admin')

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel Rain Fest' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel this event?' })
    await userEvent.type(within(dialog).getByLabelText(/Reason for guests/), 'Storm warning')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel event' }))

    expect(await screen.findByText('Cancelled Rain Fest. 2 bookings were cancelled and their guests told.')).toBeInTheDocument()
    expect(sent).toEqual({ reason: 'Storm warning' })
    const row = screen.getByText('Rain Fest').closest('tr')!
    expect(within(row).getByText('Cancelled')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Edit Rain Fest' })).not.toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Cancel Rain Fest' })).not.toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Delete Rain Fest' })).toBeInTheDocument()
  })

  it('keeps the dialog open and shows the error when the cancel is refused', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Rain Fest' })
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`POST /events/${ev.id}/cancel`]: { status: 409, body: { error: 'Cannot cancel an event that has already started' } },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel Rain Fest' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel event' }))
    expect(await screen.findByText('Cannot cancel an event that has already started')).toBeInTheDocument()
  })

  it('shows cancelled events and waitlists on the sales dashboard', async () => {
    signIn(admin)
    const row = (over: Partial<EventStats>): EventStats => ({
      id: 'e1', code: 'EV-1', name: 'Rain Fest', dateTime: new Date(Date.now() + 86_400_000).toISOString(), price: 10,
      seatsSold: 0, seatsAvailable: 0, capacity: 0, occupancyRate: 0, revenue: 0, confirmedBookings: 0, cancelledBookings: 0,
      ...over,
    })
    const body: AdminStats = {
      totals: { events: 2, upcomingEvents: 1, ticketsSold: 0, seatsAvailable: 0, revenue: 0, confirmedBookings: 0, cancelledBookings: 0, occupancyRate: 0, waitlisted: 3 },
      events: [row({ cancelled: true }), row({ id: 'e2', name: 'Sold Show', waitlisted: 3 })],
    }
    mockApi({ ...asAdmin, 'GET /admin/stats': { body } })
    renderApp('/admin/stats')
    const cancelled = (await screen.findByText('Rain Fest')).closest('tr')!
    expect(within(cancelled).getByText('Cancelled')).toBeInTheDocument()
    const sold = screen.getByText('Sold Show').closest('tr')!
    expect(within(sold).getByText('3 waiting')).toBeInTheDocument()
  })
})
