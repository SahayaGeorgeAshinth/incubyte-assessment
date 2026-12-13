import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { admin, makeBooking, makeEvent, mockApi, renderApp, signIn } from '../test/utils'
import type { PromoCode } from '../types'

const me = { 'GET /auth/me': { body: { user: { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'USER' } } } }
const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

async function openBooking(eventName: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Book tickets for ${eventName}` }))
  return screen.getByRole('dialog', { name: eventName })
}

describe('promo codes at checkout', () => {
  it('applies a code, keeps the discount as tickets change, and books with it', async () => {
    signIn()
    const ev = makeEvent({ name: 'Jazz Night', price: 200 })
    let sent: unknown
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /waitlist/me': { body: [] },
      [`POST /events/${ev.id}/promo-check`]: ({ body }) => {
        expect(body).toEqual({ code: 'twenty', tickets: 1 })
        return { body: { code: 'TWENTY', percentOff: 20, subtotal: 200, discount: 40, total: 160 } }
      },
      [`POST /events/${ev.id}/book`]: ({ body }) => {
        sent = body
        return { status: 201, body: makeBooking({ event: ev, tickets: 2, totalPrice: 320, discount: 80, promoCode: 'TWENTY' }) }
      },
    })
    renderApp('/')
    const dialog = await openBooking('Jazz Night')

    await userEvent.type(within(dialog).getByLabelText('Promo code'), 'twenty')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

    expect(await within(dialog).findByText('TWENTY · 20% off')).toBeInTheDocument()
    expect(within(dialog).getByTestId('booking-discount')).toHaveTextContent('40')
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('160')
    await userEvent.click(within(dialog).getByRole('button', { name: 'More tickets' }))
    expect(within(dialog).getByTestId('booking-discount')).toHaveTextContent('80')
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('320')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))

    expect(await screen.findByText('Booked 2 tickets for Jazz Night. You saved ₹80.00.')).toBeInTheDocument()
    expect(sent).toEqual({ tickets: 2, promoCode: 'TWENTY' })
  })

  it('explains a refused code and books at full price without it', async () => {
    signIn()
    const ev = makeEvent({ name: 'Jazz Night', price: 200 })
    let sent: unknown
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /waitlist/me': { body: [] },
      [`POST /events/${ev.id}/promo-check`]: { status: 400, body: { error: 'Promo code OLD has expired' } },
      [`POST /events/${ev.id}/book`]: ({ body }) => {
        sent = body
        return { status: 201, body: makeBooking({ event: ev, tickets: 1 }) }
      },
    })
    renderApp('/')
    const dialog = await openBooking('Jazz Night')

    await userEvent.type(within(dialog).getByLabelText('Promo code'), 'old')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

    expect(await within(dialog).findByText('Promo code OLD has expired')).toBeInTheDocument()
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('200')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
    await screen.findByText(/Booked 1 ticket/)
    expect(sent).toEqual({ tickets: 1 })
  })

  it('lets you remove a code you applied', async () => {
    signIn()
    const ev = makeEvent({ name: 'Jazz Night', price: 200 })
    mockApi({
      ...me,
      'GET /events': { body: [ev] },
      'GET /waitlist/me': { body: [] },
      [`POST /events/${ev.id}/promo-check`]: { body: { code: 'TWENTY', percentOff: 20, subtotal: 200, discount: 40, total: 160 } },
    })
    renderApp('/')
    const dialog = await openBooking('Jazz Night')
    await userEvent.type(within(dialog).getByLabelText('Promo code'), 'twenty{Enter}')
    await within(dialog).findByText('TWENTY · 20% off')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove promo code TWENTY' }))

    expect(within(dialog).queryByTestId('booking-discount')).not.toBeInTheDocument()
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('200')
  })

  it('shows what a code saved on my bookings', async () => {
    signIn()
    const b = makeBooking({ tickets: 2, totalPrice: 320, discount: 80, promoCode: 'TWENTY', event: makeEvent({ name: 'Jazz Night', price: 200 }) })
    mockApi({ ...me, 'GET /bookings/me': { body: [b] }, 'GET /waitlist/me': { body: [] } })
    renderApp('/bookings')
    expect(await screen.findByText('Saved ₹80.00 with TWENTY')).toBeInTheDocument()
  })
})

describe('admin promo codes', () => {
  const code = (over: Partial<PromoCode> = {}): PromoCode => ({
    id: 'p1', code: 'EARLY', percentOff: 20, eventId: null, eventName: null, maxUses: 50, usedCount: 3,
    expiresAt: null, active: true, createdAt: new Date().toISOString(), ...over,
  })

  it('lists codes with their usage and switches one off', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Jazz Night' })
    let switchedOff = false
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      'GET /admin/promo-codes': { body: [code(), code({ id: 'p2', code: 'JAZZ', eventId: ev.id, eventName: 'Jazz Night', maxUses: null, usedCount: 7 })] },
      'POST /admin/promo-codes/p1/deactivate': () => {
        switchedOff = true
        return { body: code({ active: false }) }
      },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Promo codes' }))
    const dialog = screen.getByRole('dialog', { name: 'Promo codes' })

    const early = (await within(dialog).findByText('EARLY')).closest('tr')!
    expect(within(early).getByText('20% off')).toBeInTheDocument()
    expect(within(early).getByText('All events')).toBeInTheDocument()
    expect(within(early).getByText('3 / 50')).toBeInTheDocument()
    const jazz = within(dialog).getByText('JAZZ').closest('tr')!
    expect(within(jazz).getByText('Jazz Night')).toBeInTheDocument()
    expect(within(jazz).getByText('7')).toBeInTheDocument()

    await userEvent.click(within(early).getByRole('button', { name: 'Switch off EARLY' }))
    expect(await within(early).findByText('Off')).toBeInTheDocument()
    expect(switchedOff).toBe(true)
  })

  it('creates a code for one event with a use limit', async () => {
    signIn(admin)
    const ev = makeEvent({ name: 'Jazz Night' })
    let sent: unknown
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [ev] },
      'GET /admin/promo-codes': { body: [] },
      'POST /admin/promo-codes': ({ body }) => {
        sent = body
        return { status: 201, body: code({ code: 'JAZZ10', percentOff: 10, eventId: ev.id, eventName: 'Jazz Night', maxUses: 25, usedCount: 0 }) }
      },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Promo codes' }))
    const dialog = screen.getByRole('dialog', { name: 'Promo codes' })
    await within(dialog).findByText('No promo codes yet.')

    await userEvent.type(within(dialog).getByLabelText('Code'), 'jazz10')
    await userEvent.type(within(dialog).getByLabelText('% off'), '10')
    await userEvent.selectOptions(within(dialog).getByLabelText('Event'), 'Jazz Night')
    await userEvent.type(within(dialog).getByLabelText(/Use limit/), '25')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create code' }))

    expect(await within(dialog).findByText('JAZZ10')).toBeInTheDocument()
    expect(sent).toEqual({ code: 'JAZZ10', percentOff: 10, eventId: ev.id, maxUses: 25 })
  })

  it('shows why a code could not be created', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /events/search?includePast=true': { body: [] },
      'GET /admin/promo-codes': { body: [] },
      'POST /admin/promo-codes': { status: 409, body: { error: 'Promo code SAVE10 already exists' } },
    })
    renderApp('/admin')
    await userEvent.click(await screen.findByRole('button', { name: 'Promo codes' }))
    const dialog = screen.getByRole('dialog', { name: 'Promo codes' })
    await userEvent.type(within(dialog).getByLabelText('Code'), 'save10')
    await userEvent.type(within(dialog).getByLabelText('% off'), '10')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create code' }))
    expect(await within(dialog).findByText('Promo code SAVE10 already exists')).toBeInTheDocument()
  })
})
