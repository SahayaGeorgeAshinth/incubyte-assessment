import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import QRCode from 'qrcode'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newRequestKey } from '../lib/ids'
import { admin, makeBooking, makeEvent, mockApi, renderApp, signIn, user } from '../test/utils'

// Edge cases the main suites don't reach: failures part-way through, keyboard
// use inside dialogs, the mobile menu, and old browsers without randomUUID.

const me = { 'GET /auth/me': { body: { user } } }
const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

afterEach(() => vi.unstubAllGlobals())

describe('ticket QR failure', () => {
  it('tells the guest to use the reference when the QR cannot be drawn', async () => {
    signIn()
    vi.spyOn(QRCode, 'toString').mockRejectedValueOnce(new Error('canvas unavailable'))
    mockApi({ ...me, 'GET /bookings/me': { body: [makeBooking({ event: makeEvent({ name: 'Future Fest' }) })] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Show ticket for Future Fest' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ticket: Future Fest' })
    expect(await within(dialog).findByText('The QR code could not be drawn. Show the reference below at the door.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('img')).not.toBeInTheDocument()
  })
})

describe('attendee list failures', () => {
  const ev = makeEvent({ name: 'Gig', code: 'GIG-1' })
  const list = { event: { id: ev.id, code: ev.code, name: ev.name, dateTime: ev.dateTime }, totalTickets: 2, checkedInTickets: 0, attendees: [{ bookingId: 'b1', name: 'Asha Rao', email: 'asha@example.com', tickets: 2, bookedAt: new Date().toISOString(), checkedInAt: null }] }

  it('shows the server error when the list cannot load', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`GET /admin/events/${ev.id}/attendees`]: { status: 500, body: { error: 'Database is unavailable' } },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Attendees for Gig' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Database is unavailable')
  })

  it('shows the error and frees the button when the CSV download fails', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      [`GET /admin/events/${ev.id}/attendees`]: { body: list },
      [`GET /admin/events/${ev.id}/attendees?format=csv`]: { status: 403, body: { error: 'Admins only' } },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Attendees for Gig' }))
    const dialog = screen.getByRole('dialog')
    const download = await within(dialog).findByRole('button', { name: /Download CSV/ })
    await userEvent.click(download)
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Admins only')
    expect(within(dialog).getByRole('button', { name: /Download CSV/ })).toBeEnabled()
  })
})

describe('dialog keyboard behaviour', () => {
  it('keeps Tab inside the dialog and closes on Escape', async () => {
    signIn()
    mockApi({ ...me, 'GET /bookings/me': { body: [makeBooking({ event: makeEvent({ name: 'Future Fest' }) })] } })
    renderApp('/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Show ticket for Future Fest' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ticket: Future Fest' })
    const buttons = within(dialog).getAllByRole('button')
    const first = buttons[0]
    const last = buttons[buttons.length - 1]
    last.focus()
    await userEvent.tab()
    expect(first).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(last).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('toasts', () => {
  it('can be dismissed by hand', async () => {
    signIn()
    const ev = makeEvent({ name: 'Packed Show', seatsAvailable: 0 })
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /events/search': { body: [ev] },
      'GET /waitlist/me': { body: [] },
      [`POST /events/${ev.id}/waitlist`]: { status: 201, body: { id: 'w1', eventId: ev.id, createdAt: new Date().toISOString(), event: ev } },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Join the waitlist for Packed Show' }))
    expect(await screen.findByText(/on the waitlist for Packed Show/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByText(/on the waitlist for Packed Show/)).not.toBeInTheDocument())
  })
})

describe('mobile menu', () => {
  it('opens and closes, and closes again after choosing a page', async () => {
    signIn()
    mockApi({ ...me, 'GET /bookings/me': { body: [] }, 'GET /waitlist/me': { body: [] } })
    renderApp('/bookings')
    const toggle = await screen.findByRole('button', { name: 'Menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const nav = screen.getByRole('navigation', { name: 'Mobile' })
    await userEvent.click(within(nav).getByRole('link', { name: 'Account' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument()
  })
})

describe('request keys on older browsers', () => {
  it('uses getRandomValues when randomUUID is missing', () => {
    vi.stubGlobal('crypto', { getRandomValues: (b: Uint8Array) => b.fill(171) })
    expect(newRequestKey()).toBe('ab'.repeat(16))
  })

  it('still makes a 32-character key with no crypto at all', () => {
    vi.stubGlobal('crypto', undefined)
    const a = newRequestKey()
    const b = newRequestKey()
    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(a).not.toBe(b)
  })
})

