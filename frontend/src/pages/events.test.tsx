import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeBooking, makeEvent, mockApi, renderApp, signIn, user } from '../test/utils'

const me = { 'GET /auth/me': { body: { user } } }

describe('events dashboard', () => {
  it('lists events with availability and disables Book when sold out or started', async () => {
    signIn()
    const open = makeEvent({ name: 'Jazz Night', seatsAvailable: 120 })
    const low = makeEvent({ name: 'Tiny Gig', seatsAvailable: 3 })
    const soldOut = makeEvent({ name: 'Sold Show', seatsAvailable: 0 })
    const started = makeEvent({ name: 'Old Show', dateTime: new Date(Date.now() - 60_000).toISOString() })
    mockApi({ ...me, 'GET /events': { body: [open, low, soldOut, started] } })
    renderApp('/')
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Book tickets for Jazz Night' })).toBeEnabled()
    expect(screen.getByText('Only 3 left')).toBeInTheDocument()
    // A sold-out event can't be booked; it offers a place on its waitlist instead.
    expect(screen.queryByRole('button', { name: /Book tickets for Sold Show/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join the waitlist for Sold Show' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Already started: Old Show' })).toBeDisabled()
    expect(screen.getByText('4 events')).toBeInTheDocument()
  })

  it('shows an empty state and an error state with retry', async () => {
    signIn()
    let fail = true
    mockApi({ ...me, 'GET /events': () => (fail ? { status: 500, body: { error: 'Database unavailable' } } : { body: [] }) })
    renderApp('/')
    expect(await screen.findByText('Database unavailable')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument()
  })

  it('searches by name with a debounce and uses the search endpoint', async () => {
    signIn()
    const urls: string[] = []
    mockApi({
      ...me,
      'GET /events': { body: [makeEvent({ name: 'Rock Fest' }), makeEvent({ name: 'Tech Summit' })] },
      'GET /events/search': ({ path }) => { urls.push(path); return { body: [makeEvent({ name: 'Rock Fest' })] } },
    })
    renderApp('/')
    await screen.findByText('Tech Summit')
    await userEvent.type(screen.getByLabelText('Search events by name'), 'rock')
    await waitFor(() => expect(screen.queryByText('Tech Summit')).not.toBeInTheDocument())
    expect(urls).toEqual(['/events/search?name=rock'])
  })

  it('applies filters and never sends an invalid range', async () => {
    signIn()
    const urls: string[] = []
    mockApi({
      ...me,
      'GET /events': { body: [] },
      'GET /events/search': ({ path }) => { urls.push(path); return { body: [] } },
    })
    renderApp('/')
    await screen.findByText('No upcoming events yet')
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }))
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'SPORTS')
    await userEvent.type(screen.getByLabelText('Min price'), '500')
    await userEvent.type(screen.getByLabelText('Max price'), '100')
    expect(await screen.findByText('Max must be at least min.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 500))
    expect(urls.some((u) => u.includes('maxPrice=100'))).toBe(false)
    await userEvent.clear(screen.getByLabelText('Max price'))
    await userEvent.type(screen.getByLabelText('Max price'), '1000')
    await waitFor(() => expect(urls.at(-1)).toBe('/events/search?category=SPORTS&minPrice=500&maxPrice=1000'))
    expect(await screen.findByText('No events match your filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(screen.getByLabelText('Category')).toHaveValue(''))
  })

  it('shows removable chips for active filters', async () => {
    signIn()
    const urls: string[] = []
    mockApi({ ...me, 'GET /events': { body: [] }, 'GET /events/search': ({ path }) => { urls.push(path); return { body: [] } } })
    renderApp('/?category=THEATRE&venue=Prithvi')
    const chips = await screen.findByRole('list', { name: 'Active filters' })
    expect(within(chips).getAllByRole('button')).toHaveLength(2)
    await userEvent.click(within(chips).getByRole('button', { name: 'Remove filter Theatre' }))
    await waitFor(() => expect(urls.at(-1)).toBe('/events/search?venue=Prithvi'))
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter Venue: Prithvi' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Active filters' })).not.toBeInTheDocument())
  })

  it('restores filters from the URL', async () => {
    signIn()
    const urls: string[] = []
    mockApi({ ...me, 'GET /events/search': ({ path }) => { urls.push(path); return { body: [] } } })
    renderApp('/?venue=Arena&includePast=true')
    await waitFor(() => expect(urls[0]).toBe('/events/search?venue=Arena&includePast=true'))
    expect(screen.getByLabelText('Venue')).toHaveValue('Arena')
  })

  it('sorts by price', async () => {
    signIn()
    mockApi({ ...me, 'GET /events': { body: [makeEvent({ name: 'Pricey', price: 900 }), makeEvent({ name: 'Cheap', price: 100 })] } })
    renderApp('/')
    await screen.findByText('Pricey')
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'price-asc')
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual(['Cheap', 'Pricey'])
  })
})

describe('booking', () => {
  it('books tickets with the quantity picker and shows the total', async () => {
    signIn()
    const ev = makeEvent({ name: 'Jazz Night', price: 250, seatsAvailable: 3 })
    let booked: unknown
    let listCalls = 0
    mockApi({
      ...me,
      'GET /events': () => { listCalls++; return { body: [listCalls > 1 ? { ...ev, seatsAvailable: 1 } : ev] } },
      [`POST /events/${ev.id}/book`]: ({ body }) => { booked = body; return { status: 201, body: makeBooking({ event: ev, tickets: 2, totalPrice: 500 }) } },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Book tickets for Jazz Night' }))
    const dialog = screen.getByRole('dialog')
    const more = within(dialog).getByRole('button', { name: 'More tickets' })
    await userEvent.click(more)
    await userEvent.click(more)
    await userEvent.click(more) // capped at 3 seats
    expect(within(dialog).getByLabelText('Tickets')).toHaveValue('3')
    expect(more).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Fewer tickets' }))
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('500')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
    expect(await screen.findByText('Booked 2 tickets for Jazz Night.')).toBeInTheDocument()
    expect(booked).toEqual({ tickets: 2 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Only 1 left')).toBeInTheDocument()
  })

  it('blocks invalid typed quantities', async () => {
    signIn()
    const ev = makeEvent({ name: 'Gig', seatsAvailable: 5 })
    mockApi({ ...me, 'GET /events': { body: [ev] } })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Book tickets for Gig' }))
    const input = screen.getByLabelText('Tickets')
    await userEvent.clear(input)
    await userEvent.type(input, '9')
    expect(screen.getByRole('alert')).toHaveTextContent('Only 5 seats left.')
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeDisabled()
    await userEvent.clear(input)
    await userEvent.type(input, '-2.5e')
    expect(input).toHaveValue('25') // non-digits are stripped
    await userEvent.clear(input)
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeDisabled()
  })

  it('shows a conflict from the server and refreshes the list', async () => {
    signIn()
    const ev = makeEvent({ name: 'Hot Show', seatsAvailable: 2 })
    let calls = 0
    mockApi({
      ...me,
      'GET /events': () => { calls++; return { body: [calls > 1 ? { ...ev, seatsAvailable: 0 } : ev] } },
      [`POST /events/${ev.id}/book`]: { status: 409, body: { error: 'Not enough seats available' } },
    })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Book tickets for Hot Show' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Not enough seats available')
    await waitFor(() => expect(calls).toBe(2))
  })

  it('closes the dialog with Escape', async () => {
    signIn()
    mockApi({ ...me, 'GET /events': { body: [makeEvent({ name: 'Gig' })] } })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Book tickets for Gig' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

})
