import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import QRCode from 'qrcode'
import { describe, expect, it, vi } from 'vitest'
import { admin, makeBooking, makeEvent, mockApi, renderApp, signIn, user } from '../test/utils'

const me = { 'GET /auth/me': { body: { user } } }
const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

describe('e-ticket on My bookings', () => {
  it('shows a QR code ticket with the reference, seats and venue', async () => {
    signIn()
    const draw = vi.spyOn(QRCode, 'toString')
    const b = makeBooking({ id: '3f2b0c4e-1111-4000-8000-000000000000', tickets: 3, event: makeEvent({ name: 'Future Fest', venue: 'Expo Grounds' }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Show ticket for Future Fest' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ticket: Future Fest' })
    const qr = await within(dialog).findByRole('img', { name: 'QR code for booking 3F2B0C4E' })
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/)
    expect(draw).toHaveBeenCalledWith(`${window.location.origin}/check-in/3f2b0c4e-1111-4000-8000-000000000000`, expect.anything())
    expect(within(dialog).getByText('3F2B0C4E')).toBeInTheDocument()
    expect(within(dialog).getByText('3 tickets')).toBeInTheDocument()
    expect(within(dialog).getByText('Expo Grounds')).toBeInTheDocument()
    expect(within(dialog).getByText('Show this at the door. One scan admits all 3 guests.')).toBeInTheDocument()
  })

  it('says when a ticket has been used, and stops it being cancelled', async () => {
    signIn()
    const b = makeBooking({ checkedInAt: new Date().toISOString(), event: makeEvent({ name: 'Future Fest' }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] } })
    renderApp('/bookings')
    const cancel = await screen.findByRole('button', { name: 'Cancel booking for Future Fest' })
    expect(cancel).toBeDisabled()
    expect(cancel).toHaveAttribute('title', 'You have been checked in, so this booking can no longer be cancelled')
    await userEvent.click(screen.getByRole('button', { name: 'Show ticket for Future Fest' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ticket: Future Fest' })
    expect(within(dialog).getByText(/^Checked in /)).toBeInTheDocument()
  })

  it('is not offered for a cancelled booking', async () => {
    signIn()
    const b = makeBooking({ status: 'CANCELLED', cancelledAt: new Date().toISOString(), event: makeEvent({ name: 'Changed Mind' }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('tab', { name: /Cancelled/ }))
    expect(screen.getByText('Changed Mind')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show ticket/ })).not.toBeInTheDocument()
  })
})

const ticket = (over: Record<string, unknown> = {}) => ({
  bookingId: 'b1', ref: 'B1ABCDEF', name: 'Asha Rao', email: 'asha@example.com', tickets: 2,
  checkedInAt: '2027-03-05T18:02:00.000Z', ...over,
})

async function openCheckIn(routes: Parameters<typeof mockApi>[0]) {
  signIn(admin)
  const ev = makeEvent({ id: 'ev1', name: 'Rock Night' })
  mockApi({ ...asAdmin, 'GET /events/search?includePast=true': { body: [ev] }, ...routes })
  renderApp('/admin')
  await userEvent.click(await screen.findByRole('button', { name: 'Check in guests for Rock Night' }))
  const dialog = await screen.findByRole('dialog', { name: 'Check-in: Rock Night' })
  return { dialog, input: within(dialog).getByRole('textbox', { name: 'Ticket code' }) }
}

describe('door check-in for admins', () => {
  it('checks a guest in from a scanned code, then clears the box for the next guest', async () => {
    const sent: unknown[] = []
    const { dialog, input } = await openCheckIn({
      'POST /admin/events/ev1/check-in': ({ body }) => {
        sent.push(body)
        return { body: { result: 'CHECKED_IN', ticket: ticket(), totals: { checkedInTickets: 2, totalTickets: 5 } } }
      },
    })
    expect(input).toHaveFocus()
    await userEvent.type(input, 'TICKETHIVE:b1{Enter}')
    const status = await within(dialog).findByRole('status')
    expect(status).toHaveTextContent('Checked in: Asha Rao, 2 tickets')
    expect(within(dialog).getByText('2 of 5 tickets checked in')).toBeInTheDocument()
    expect(sent).toEqual([{ code: 'TICKETHIVE:b1' }])
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
  })

  it('warns when a ticket was already used and says when', async () => {
    const { dialog, input } = await openCheckIn({
      'POST /admin/events/ev1/check-in': { body: { result: 'ALREADY_CHECKED_IN', ticket: ticket(), totals: { checkedInTickets: 2, totalTickets: 5 } } },
    })
    await userEvent.type(input, 'B1ABCDEF{Enter}')
    const status = await within(dialog).findByRole('status')
    expect(status).toHaveTextContent(/^Already checked in: Asha Rao, 2 tickets, at /)
    expect(within(dialog).queryByRole('button', { name: /Undo/ })).not.toBeInTheDocument()
  })

  it('shows why a ticket was refused and keeps the code so it can be corrected', async () => {
    const { dialog, input } = await openCheckIn({
      'POST /admin/events/ev1/check-in': { status: 409, body: { error: 'This booking was cancelled' } },
    })
    await userEvent.type(input, 'B1ABCDEF{Enter}')
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This booking was cancelled')
    expect(input).toHaveValue('B1ABCDEF')
    expect(input).toHaveFocus()
  })

  it('asks for a code instead of sending an empty one', async () => {
    let called = false
    const { dialog, input } = await openCheckIn({
      'POST /admin/events/ev1/check-in': () => { called = true; return { body: {} } },
    })
    await userEvent.type(input, '   {Enter}')
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Enter or scan a ticket code')
    expect(called).toBe(false)
  })

  it('sends one request even if Enter is pressed twice quickly', async () => {
    let calls = 0
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => { release = r })
    const { dialog, input } = await openCheckIn({
      'POST /admin/events/ev1/check-in': () => { calls++; return { body: { result: 'CHECKED_IN', ticket: ticket(), totals: { checkedInTickets: 2, totalTickets: 5 } } } },
    })
    const fetchSpy = globalThis.fetch as unknown as { getMockImplementation: () => (...a: unknown[]) => Promise<Response> }
    const original = fetchSpy.getMockImplementation()
    ;(globalThis.fetch as unknown as { mockImplementation: (f: unknown) => void }).mockImplementation(async (...args: unknown[]) => {
      await gate
      return original(...args)
    })
    await userEvent.type(input, 'B1ABCDEF{Enter}{Enter}')
    release()
    await within(dialog).findByRole('status')
    expect(calls).toBe(1)
  })

  it('undoes a check-in made by mistake', async () => {
    const { dialog, input } = await openCheckIn({
      'POST /admin/events/ev1/check-in': { body: { result: 'CHECKED_IN', ticket: ticket(), totals: { checkedInTickets: 2, totalTickets: 5 } } },
      'DELETE /admin/events/ev1/check-in/b1': { body: { result: 'NOT_CHECKED_IN', ticket: ticket({ checkedInAt: null }), totals: { checkedInTickets: 0, totalTickets: 5 } } },
    })
    await userEvent.type(input, 'B1ABCDEF{Enter}')
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Undo check-in for Asha Rao' }))
    await waitFor(() => expect(within(dialog).getByRole('status')).toHaveTextContent('Check-in undone for Asha Rao'))
    expect(within(dialog).getByText('0 of 5 tickets checked in')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Undo/ })).not.toBeInTheDocument()
  })
})

describe('attendee list check-in status', () => {
  it('marks who has arrived and counts their tickets', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Rock Night' })
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`GET /admin/events/${ev.id}/attendees`]: {
        body: {
          event: { id: ev.id, code: ev.code, name: ev.name, dateTime: ev.dateTime },
          totalTickets: 3,
          checkedInTickets: 2,
          attendees: [
            { bookingId: 'b1', name: 'Asha Rao', email: 'asha@example.com', tickets: 2, bookedAt: new Date().toISOString(), checkedInAt: new Date().toISOString() },
            { bookingId: 'b2', name: 'Ben Ode', email: 'ben@example.com', tickets: 1, bookedAt: new Date().toISOString(), checkedInAt: null },
          ],
        },
      },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Attendees for Rock Night' }))
    const dialog = await screen.findByRole('dialog', { name: 'Attendees: Rock Night' })
    expect(await within(dialog).findByText('3 tickets across 2 bookings · 2 checked in')).toBeInTheDocument()
    const [, asha, ben] = within(dialog).getAllByRole('row')
    expect(within(asha).getByText('Checked in')).toBeInTheDocument()
    expect(within(ben).getByText('Not yet')).toBeInTheDocument()
  })
})
