import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { admin, makeToken, mockApi, renderApp, signIn, user } from '../test/utils'

const ID = '3f2b0c4e-1111-4000-8000-000000000000'
const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

const lookup = (ticket: Record<string, unknown> = {}, event: Record<string, unknown> = {}) => ({
  body: {
    ticket: { bookingId: ID, ref: '3F2B0C4E', name: 'Asha Rao', email: 'asha@example.com', tickets: 3, status: 'CONFIRMED', checkedInAt: null, ...ticket },
    event: { id: 'ev1', code: 'ROCK-1', name: 'Rock Night', venue: 'Arena', dateTime: '2027-03-05T18:00:00.000Z', cancelledAt: null, ...event },
  },
})
const checked = (result: string, checkedInAt: string | null) => ({
  body: {
    result,
    ticket: { bookingId: ID, ref: '3F2B0C4E', name: 'Asha Rao', email: 'asha@example.com', tickets: 3, checkedInAt },
    totals: { checkedInTickets: result === 'CHECKED_IN' ? 5 : 2, totalTickets: 9 },
  },
})

describe('opening a ticket link from its QR code', () => {
  it('shows door staff the guest and event first, and checks nobody in until they press the button', async () => {
    signIn(admin)
    const sent: unknown[] = []
    mockApi({
      ...asAdmin,
      [`GET /admin/tickets/${ID}`]: lookup(),
      'POST /admin/events/ev1/check-in': ({ body }) => { sent.push(body); return checked('CHECKED_IN', '2027-03-05T18:02:00.000Z') },
    })
    renderApp(`/check-in/${ID}`)

    const card = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    expect(within(card).getByText('Asha Rao')).toBeInTheDocument()
    expect(within(card).getByText('3 tickets')).toBeInTheDocument()
    expect(within(card).getByText('Rock Night')).toBeInTheDocument()
    expect(within(card).getByText('Arena')).toBeInTheDocument()
    expect(sent).toEqual([])

    await userEvent.click(within(card).getByRole('button', { name: 'Check in 3 guests' }))
    expect(await within(card).findByRole('status')).toHaveTextContent('Checked in: Asha Rao, 3 tickets')
    expect(within(card).getByText('5 of 9 tickets checked in for Rock Night')).toBeInTheDocument()
    expect(sent).toEqual([{ code: ID }])
    expect(within(card).queryByRole('button', { name: /^Check in/ })).not.toBeInTheDocument()
  })

  it('undoes a check-in pressed by mistake', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      [`GET /admin/tickets/${ID}`]: lookup({ tickets: 1 }),
      'POST /admin/events/ev1/check-in': checked('CHECKED_IN', '2027-03-05T18:02:00.000Z'),
      [`DELETE /admin/events/ev1/check-in/${ID}`]: checked('NOT_CHECKED_IN', null),
    })
    renderApp(`/check-in/${ID}`)
    const card = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    await userEvent.click(within(card).getByRole('button', { name: 'Check in 1 guest' }))
    await userEvent.click(await within(card).findByRole('button', { name: 'Undo check-in for Asha Rao' }))
    expect(await within(card).findByText('Check-in undone for Asha Rao')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Check in 1 guest' })).toBeEnabled()
  })

  it('shows why an undo failed and keeps the guest checked in', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      [`GET /admin/tickets/${ID}`]: lookup(),
      'POST /admin/events/ev1/check-in': checked('CHECKED_IN', '2027-03-05T18:02:00.000Z'),
      [`DELETE /admin/events/ev1/check-in/${ID}`]: { status: 500, body: { error: 'Something went wrong' } },
    })
    renderApp(`/check-in/${ID}`)
    const card = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    await userEvent.click(within(card).getByRole('button', { name: 'Check in 3 guests' }))
    await userEvent.click(await within(card).findByRole('button', { name: 'Undo check-in for Asha Rao' }))
    expect(await within(card).findByRole('alert')).toHaveTextContent('Something went wrong')
    expect(within(card).getByRole('status')).toHaveTextContent('Checked in: Asha Rao, 3 tickets')
  })

  it('says when the ticket was already used, and offers no second check-in', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, [`GET /admin/tickets/${ID}`]: lookup({ checkedInAt: '2027-03-05T18:02:00.000Z' }) })
    renderApp(`/check-in/${ID}`)
    const card = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    expect(within(card).getByRole('status')).toHaveTextContent(/^Already checked in at /)
    expect(within(card).queryByRole('button', { name: /^Check in/ })).not.toBeInTheDocument()
  })

  it('refuses a cancelled booking or a cancelled event without offering check-in', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, [`GET /admin/tickets/${ID}`]: lookup({ status: 'CANCELLED' }) })
    const first = renderApp(`/check-in/${ID}`)
    const card = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    expect(within(card).getByRole('alert')).toHaveTextContent('This booking was cancelled')
    expect(within(card).queryByRole('button', { name: /^Check in/ })).not.toBeInTheDocument()
    first.unmount()

    mockApi({ ...asAdmin, [`GET /admin/tickets/${ID}`]: lookup({}, { cancelledAt: '2027-03-01T10:00:00.000Z' }) })
    renderApp(`/check-in/${ID}`)
    const again = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    expect(within(again).getByRole('alert')).toHaveTextContent('Rock Night was cancelled')
    expect(within(again).queryByRole('button', { name: /^Check in/ })).not.toBeInTheDocument()
  })

  it('shows why the server refused a check-in, and lets staff try again', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      [`GET /admin/tickets/${ID}`]: lookup(),
      'POST /admin/events/ev1/check-in': { status: 409, body: { error: 'Check-in for this event has closed' } },
    })
    renderApp(`/check-in/${ID}`)
    const card = await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })
    await userEvent.click(within(card).getByRole('button', { name: 'Check in 3 guests' }))
    expect(await within(card).findByRole('alert')).toHaveTextContent('Check-in for this event has closed')
    expect(within(card).getByRole('button', { name: 'Check in 3 guests' })).toBeEnabled()
  })

  it('says plainly when no booking matches the link', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, 'GET /admin/tickets/nonsense': { status: 404, body: { error: 'No booking matches this ticket' } } })
    renderApp('/check-in/nonsense')
    expect(await screen.findByRole('alert')).toHaveTextContent('No booking matches this ticket')
    expect(screen.queryByRole('button', { name: /^Check in/ })).not.toBeInTheDocument()
  })

  it('tells a guest who scans their own ticket to show it at the door, without asking the admin API', async () => {
    signIn(user)
    const api = mockApi({ 'GET /auth/me': { body: { user } } })
    renderApp(`/check-in/${ID}`)
    expect(await screen.findByRole('heading', { name: 'This is a TicketHive ticket' })).toBeInTheDocument()
    expect(screen.getByText('Show it to the staff at the door. They check you in from their own phone or scanner.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to my bookings' })).toHaveAttribute('href', '/bookings')
    expect(api.mock.calls.some(([url]) => String(url).includes('/admin/'))).toBe(false)
  })

  it('sends staff who are signed out to sign in, then straight back to the ticket', async () => {
    mockApi({
      'POST /auth/login': { body: { token: makeToken(), user: admin } },
      ...asAdmin,
      [`GET /admin/tickets/${ID}`]: lookup(),
    })
    renderApp(`/check-in/${ID}`)
    await userEvent.type(await screen.findByLabelText('Email'), 'admin@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'Admin12345')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('region', { name: 'Ticket 3F2B0C4E' })).toBeInTheDocument()
  })
})
