import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { admin, DAY, makeBooking, makeEvent, mockApi, renderApp, signIn, user } from '../test/utils'

const me = { 'GET /auth/me': { body: { user } } }

describe('my bookings', () => {
  it('groups bookings into upcoming, past and cancelled', async () => {
    signIn()
    const up = makeBooking({ event: makeEvent({ name: 'Future Fest' }) })
    const past = makeBooking({ event: makeEvent({ name: 'Last Year', dateTime: new Date(Date.now() - DAY).toISOString() }) })
    const cancelled = makeBooking({ status: 'CANCELLED', cancelledAt: new Date().toISOString(), event: makeEvent({ name: 'Changed Mind' }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [up, past, cancelled] } })
    renderApp('/bookings')
    expect(await screen.findByText('Future Fest')).toBeInTheDocument()
    expect(screen.queryByText('Last Year')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /Past/ }))
    expect(screen.getByText('Last Year')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel booking for Last Year' })).toBeDisabled()
    await userEvent.click(screen.getByRole('tab', { name: /Cancelled/ }))
    expect(screen.getByText('Changed Mind')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancel booking for/ })).not.toBeInTheDocument()
  })

  it('cancels after confirmation and moves the booking to Cancelled', async () => {
    signIn()
    const b = makeBooking({ tickets: 3, event: makeEvent({ name: 'Future Fest' }) })
    let cancelCalls = 0
    mockApi({
      ...me,
      'GET /bookings/me': { body: [b] },
      [`POST /bookings/${b.id}/cancel`]: () => { cancelCalls++; return { body: { ...b, status: 'CANCELLED', cancelledAt: new Date().toISOString() } } },
    })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking for Future Fest' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel this booking?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }))
    expect(cancelCalls).toBe(0)
    await userEvent.click(screen.getByRole('button', { name: 'Cancel booking for Future Fest' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel booking' }))
    expect(await screen.findByText('Cancelled 3 tickets for Future Fest.')).toBeInTheDocument()
    expect(cancelCalls).toBe(1)
    expect(screen.getByText('No upcoming bookings')).toBeInTheDocument()
  })

  it('reports a failed cancel and reloads', async () => {
    signIn()
    const b = makeBooking({ event: makeEvent({ name: 'Future Fest' }) })
    let loads = 0
    mockApi({
      ...me,
      'GET /bookings/me': () => { loads++; return { body: [b] } },
      [`POST /bookings/${b.id}/cancel`]: { status: 409, body: { error: 'Booking already cancelled' } },
    })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking for Future Fest' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel booking' }))
    expect(await screen.findByText('Booking already cancelled')).toBeInTheDocument()
    await waitFor(() => expect(loads).toBe(2))
  })

  it('shows an empty state', async () => {
    signIn()
    mockApi({ ...me, 'GET /bookings/me': { body: [] } })
    renderApp('/bookings')
    expect(await screen.findByText('No upcoming bookings')).toBeInTheDocument()
  })
})

describe('admin', () => {
  const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

  it('keeps regular users out and hides the nav link', async () => {
    signIn(user)
    mockApi({ ...me, 'GET /events': { body: [] } })
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'Find your next event' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('lists events with stats and hides past ones by default', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [
        makeEvent({ name: 'Upcoming One', seatsAvailable: 10 }),
        makeEvent({ name: 'Full One', seatsAvailable: 0 }),
        makeEvent({ name: 'Old One', dateTime: new Date(Date.now() - DAY).toISOString() }),
      ] },
    })
    renderApp('/admin')
    expect(await screen.findByText('Upcoming One')).toBeInTheDocument()
    expect(screen.queryByText('Old One')).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Show past events'))
    expect(screen.getByText('Old One')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add seats to Old One' })).toBeDisabled()
  })

  it('does not offer to edit an event that has already started', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [
        makeEvent({ name: 'Upcoming One' }),
        makeEvent({ name: 'Old One', dateTime: new Date(Date.now() - DAY).toISOString() }),
      ] },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByLabelText('Show past events'))
    expect(screen.getByRole('button', { name: 'Edit Upcoming One' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Edit Old One' })).toBeDisabled()
  })

  it('creates an event with validation and server errors', async () => {
    signIn(admin)
    const created: unknown[] = []
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [] },
      'POST /events': ({ body }) => {
        created.push(body)
        if (created.length === 1) return { status: 409, body: { error: 'Event code already exists' } }
        return { status: 201, body: { ...makeEvent(), ...(body as object), id: 'new1' } }
      },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'New event' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create event' }))
    expect(within(dialog).getByText('Event code is required.')).toBeInTheDocument()
    expect(created).toHaveLength(0)

    await userEvent.type(within(dialog).getByLabelText('Event code'), 'rock-27')
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Rock Night')
    await userEvent.type(within(dialog).getByLabelText('Venue'), 'Arena')
    await userEvent.selectOptions(within(dialog).getByLabelText('Category'), 'SPORTS')
    const future = new Date(Date.now() + 30 * DAY)
    const pad = (n: number) => String(n).padStart(2, '0')
    const local = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T19:30`
    const dt = within(dialog).getByLabelText('Date and time')
    await userEvent.type(dt, local)
    await userEvent.type(within(dialog).getByLabelText('Ticket price'), '499.5')
    await userEvent.type(within(dialog).getByLabelText('Seats available'), '200')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create event' }))
    expect(await within(dialog).findByText('Event code already exists', { selector: '#ev-code-error' })).toBeInTheDocument()

    await userEvent.clear(within(dialog).getByLabelText('Event code'))
    await userEvent.type(within(dialog).getByLabelText('Event code'), 'rock-28')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create event' }))
    expect(await screen.findByText('Created Rock Night.')).toBeInTheDocument()
    expect(created[1]).toMatchObject({ code: 'ROCK-28', name: 'Rock Night', venue: 'Arena', category: 'SPORTS', price: 499.5, seatsAvailable: 200 })
    expect(screen.getByText('Rock Night')).toBeInTheDocument()
  })

  it('edits only the changed fields', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Old Name' })
    let sent: unknown
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`PUT /events/${ev.id}`]: ({ body }) => { sent = body; return { body: { ...ev, ...(body as object) } } },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Old Name' }))
    const name = within(screen.getByRole('dialog')).getByLabelText('Name')
    await userEvent.clear(name)
    await userEvent.type(name, 'New Name')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Saved New Name.')).toBeInTheDocument()
    expect(sent).toEqual({ name: 'New Name' })
  })

  it('adds seats and validates the amount', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Gig', seatsAvailable: 5 })
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`POST /events/${ev.id}/add-seats`]: ({ body }) => ({ body: { ...ev, seatsAvailable: 5 + (body as { seats: number }).seats } }),
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Add seats to Gig' }))
    const input = screen.getByLabelText('Seats to add')
    await userEvent.type(input, '0')
    await userEvent.click(screen.getByRole('button', { name: 'Add seats' }))
    expect(screen.getByText('Enter a whole number of at least 1.')).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, '20')
    await userEvent.click(screen.getByRole('button', { name: 'Add seats' }))
    expect(await screen.findByText('Gig now has 25 seats.')).toBeInTheDocument()
  })

  it('deletes after confirmation and surfaces a refusal', async () => {
    signIn(admin)
    const a = makeEvent({ name: 'Removable' })
    const b = makeEvent({ name: 'Has Bookings' })
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [a, b] },
      [`DELETE /events/${a.id}`]: { status: 204 },
      [`DELETE /events/${b.id}`]: { status: 409, body: { error: 'Event has confirmed bookings' } },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Removable' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete event' }))
    expect(await screen.findByText('Deleted Removable.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete Removable' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete Has Bookings' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete event' }))
    expect(await screen.findByText('Event has confirmed bookings')).toBeInTheDocument()
    expect(screen.getByText('Has Bookings')).toBeInTheDocument()
  })
})

describe('routing', () => {
  it('shows a 404 page for unknown routes', async () => {
    signIn()
    mockApi(me)
    renderApp('/nope')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
