import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { formatMoney } from '../lib/format'
import { admin, DAY, mockApi, renderApp, signIn, user } from '../test/utils'
import type { AdminStats, EventStats } from '../types'

const asAdmin = { 'GET /auth/me': { body: { user: admin } } }

let seq = 0
function row(over: Partial<EventStats> = {}): EventStats {
  seq++
  return {
    id: `s${seq}`,
    code: `ST-${seq}`,
    name: `Stat Event ${seq}`,
    dateTime: new Date(Date.now() + 5 * DAY).toISOString(),
    price: 100,
    seatsSold: 0,
    seatsAvailable: 10,
    capacity: 10,
    occupancyRate: 0,
    revenue: 0,
    confirmedBookings: 0,
    cancelledBookings: 0,
    ...over,
  }
}

function stats(events: EventStats[], totals: Partial<AdminStats['totals']> = {}): AdminStats {
  return {
    totals: {
      events: events.length,
      upcomingEvents: events.length,
      ticketsSold: 0,
      seatsAvailable: 0,
      revenue: 0,
      confirmedBookings: 0,
      cancelledBookings: 0,
      occupancyRate: 0,
      ...totals,
    },
    events,
  }
}

describe('admin sales dashboard', () => {
  it('writes large counts with thousands separators, like the rest of the app', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /admin/stats': {
        body: stats([row({ name: 'Big Final', seatsSold: 1200, seatsAvailable: 800, capacity: 2000 })], {
          ticketsSold: 1200,
          seatsAvailable: 1913,
          confirmedBookings: 1500,
        }),
      },
    })
    renderApp('/admin/stats')

    const sold = await screen.findByRole('group', { name: 'Tickets sold' })
    expect(within(sold).getByText((1200).toLocaleString())).toBeInTheDocument()
    expect(within(sold).getByText(`${(1913).toLocaleString()} seats still available`)).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Bookings' })).getByText((1500).toLocaleString())).toBeInTheDocument()
    const bigRow = screen.getByRole('row', { name: /Big Final/ })
    expect(within(bigRow).getByText(`${(1200).toLocaleString()} / ${(2000).toLocaleString()}`)).toBeInTheDocument()
  })

  it('shows headline totals: revenue, tickets sold, occupancy and bookings', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /admin/stats': {
        body: stats([row()], { revenue: 12345.5, ticketsSold: 80, seatsAvailable: 70, occupancyRate: 0.5333, upcomingEvents: 3, events: 4, confirmedBookings: 21, cancelledBookings: 2 }),
      },
    })
    renderApp('/admin/stats')

    const revenue = await screen.findByRole('group', { name: 'Revenue' })
    expect(within(revenue).getByText(formatMoney(12345.5))).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Tickets sold' })).getByText('80')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Occupancy' })).getByText('53.3%')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Upcoming events' })).getByText('3 of 4')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Bookings' })).getByText('21')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Bookings' })).getByText('2 cancelled')).toBeInTheDocument()
  })

  it('lists each event with seats sold of capacity, an occupancy meter and revenue', async () => {
    signIn(admin)
    mockApi({
      ...asAdmin,
      'GET /admin/stats': {
        body: stats([
          row({ name: 'Rock Night', seatsSold: 6, seatsAvailable: 4, capacity: 10, occupancyRate: 0.6, revenue: 130 }),
          row({ name: 'Packed Gig', seatsSold: 50, seatsAvailable: 0, capacity: 50, occupancyRate: 1, revenue: 5000 }),
        ]),
      },
    })
    renderApp('/admin/stats')

    const rock = (await screen.findByText('Rock Night')).closest('tr')!
    expect(within(rock).getByText('6 / 10')).toBeInTheDocument()
    expect(within(rock).getByRole('meter', { name: 'Occupancy for Rock Night' })).toHaveAttribute('aria-valuenow', '60')
    expect(within(rock).getByText(formatMoney(130))).toBeInTheDocument()
    const packed = screen.getByText('Packed Gig').closest('tr')!
    expect(within(packed).getByText('Sold out')).toBeInTheDocument()
    expect(within(rock).queryByText('Sold out')).not.toBeInTheDocument()
  })

  it('treats an upcoming event with no seats at all as sold out', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, 'GET /admin/stats': { body: stats([row({ name: 'Zero Cap', seatsSold: 0, seatsAvailable: 0, capacity: 0 })]) } })
    renderApp('/admin/stats')

    const zero = (await screen.findByText('Zero Cap')).closest('tr')!
    expect(within(zero).getByText('0 / 0')).toBeInTheDocument()
    expect(within(zero).getByText('Sold out')).toBeInTheDocument()
  })

  it('marks events that have already happened as past', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, 'GET /admin/stats': { body: stats([row({ name: 'Old Show', dateTime: new Date(Date.now() - DAY).toISOString() })]) } })
    renderApp('/admin/stats')

    const old = (await screen.findByText('Old Show')).closest('tr')!
    expect(within(old).getByText('Past')).toBeInTheDocument()
  })

  it('shows an empty state when there are no events', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, 'GET /admin/stats': { body: stats([]) } })
    renderApp('/admin/stats')

    expect(await screen.findByText('No sales yet')).toBeInTheDocument()
  })

  it('shows the error and retries on request', async () => {
    signIn(admin)
    let calls = 0
    mockApi({
      ...asAdmin,
      'GET /admin/stats': () => (++calls === 1 ? { status: 500, body: { error: 'Internal server error' } } : { body: stats([row({ name: 'Back Again' })]) }),
    })
    renderApp('/admin/stats')

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Back Again')).toBeInTheDocument()
  })

  it('is linked from the admin navigation', async () => {
    signIn(admin)
    mockApi({ ...asAdmin, 'GET /admin/stats': { body: stats([]) } })
    renderApp('/admin/stats')

    expect(await screen.findAllByRole('link', { name: 'Sales' })).not.toHaveLength(0)
  })

  it('keeps regular users out', async () => {
    signIn(user)
    mockApi({ 'GET /auth/me': { body: { user } }, 'GET /events': { body: [] } })
    renderApp('/admin/stats')

    expect(await screen.findByRole('heading', { name: 'Find your next event' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sales' })).not.toBeInTheDocument()
  })
})
