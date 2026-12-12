import { describe, expect, it } from 'vitest'
import { activeFilterCount, EMPTY_FILTERS, filtersFromParams, filtersToParams, sortEvents, toApiFilters, validateFilters } from './filters'
import { buildSearchQuery } from '../api'
import { makeEvent } from '../test/utils'

describe('filters', () => {
  it('round-trips through URL params', () => {
    const f = { ...EMPTY_FILTERS, name: 'rock', category: 'CONCERT', includePast: true }
    const p = filtersToParams(f, 'price-asc')
    expect(p.toString()).toBe('name=rock&category=CONCERT&includePast=true&sort=price-asc')
    expect(filtersFromParams(p)).toEqual(f)
  })
  it('validates date and price ranges', () => {
    expect(validateFilters({ ...EMPTY_FILTERS, from: '2027-02-02', to: '2027-02-01' }).to).toMatch(/on or after/)
    expect(validateFilters({ ...EMPTY_FILTERS, from: '2027-02-01', to: '2027-02-01' })).toEqual({})
    expect(validateFilters({ ...EMPTY_FILTERS, minPrice: '100', maxPrice: '50' }).maxPrice).toMatch(/at least min/)
    expect(validateFilters({ ...EMPTY_FILTERS, minPrice: '-5' }).minPrice).toBeDefined()
    expect(validateFilters({ ...EMPTY_FILTERS, maxPrice: 'abc' }).maxPrice).toBeDefined()
  })
  it('compares prices numerically, not as strings', () => {
    expect(validateFilters({ ...EMPTY_FILTERS, minPrice: '9', maxPrice: '10' })).toEqual({})
  })
  it('sends whole local days for the date range', () => {
    const api = toApiFilters({ ...EMPTY_FILTERS, from: '2027-02-01', to: '2027-02-01', name: '  rock ' })
    expect(api.name).toBe('rock')
    expect(api.from).toBe(new Date('2027-02-01T00:00:00').toISOString())
    expect(api.to).toBe(new Date('2027-02-01T23:59:59.999').toISOString())
  })
  it('counts active filters', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0)
    expect(activeFilterCount({ ...EMPTY_FILTERS, venue: ' ', category: 'SPORTS', includePast: true })).toBe(2)
  })
  it('builds a query string without empty values', () => {
    expect(buildSearchQuery({ name: ' a&b ', venue: '', includePast: false, minPrice: '0' })).toBe('name=a%26b&minPrice=0')
    expect(buildSearchQuery({})).toBe('')
  })
  it('sorts by date, price and seats', () => {
    const a = makeEvent({ price: 300, seatsAvailable: 5, dateTime: '2027-03-01T00:00:00Z' })
    const b = makeEvent({ price: 100, seatsAvailable: 50, dateTime: '2027-02-01T00:00:00Z' })
    const c = makeEvent({ price: 200, seatsAvailable: 20, dateTime: '2027-01-01T00:00:00Z' })
    expect(sortEvents([a, b, c], 'date').map((e) => e.id)).toEqual([c.id, b.id, a.id])
    expect(sortEvents([a, b, c], 'price-asc').map((e) => e.id)).toEqual([b.id, c.id, a.id])
    expect(sortEvents([a, b, c], 'price-desc').map((e) => e.id)).toEqual([a.id, c.id, b.id])
    expect(sortEvents([a, b, c], 'seats').map((e) => e.id)).toEqual([b.id, c.id, a.id])
  })
})
