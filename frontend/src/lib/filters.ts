import type { EventFilters, EventItem } from '../types'

export interface FilterForm {
  name: string
  venue: string
  category: string
  from: string // yyyy-mm-dd
  to: string
  minPrice: string
  maxPrice: string
  includePast: boolean
}

export const EMPTY_FILTERS: FilterForm = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '', includePast: false }

export type SortKey = 'date' | 'price-asc' | 'price-desc' | 'seats'

export function filtersFromParams(p: URLSearchParams): FilterForm {
  return {
    name: p.get('name') ?? '',
    venue: p.get('venue') ?? '',
    category: p.get('category') ?? '',
    from: p.get('from') ?? '',
    to: p.get('to') ?? '',
    minPrice: p.get('minPrice') ?? '',
    maxPrice: p.get('maxPrice') ?? '',
    includePast: p.get('includePast') === 'true',
  }
}

export function filtersToParams(f: FilterForm, sort: SortKey): URLSearchParams {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(f)) {
    if (k === 'includePast') { if (v) p.set(k, 'true'); continue }
    if (typeof v === 'string' && v.trim()) p.set(k, v.trim())
  }
  if (sort !== 'date') p.set('sort', sort)
  return p
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const PRICE_RE = /^\d+(\.\d{1,2})?$/

/** Client-side checks that mirror the server's 400 rules, so we never send a search we know will fail. */
export function validateFilters(f: FilterForm): Partial<Record<keyof FilterForm, string>> {
  const e: Partial<Record<keyof FilterForm, string>> = {}
  if (f.from && !DATE_RE.test(f.from)) e.from = 'Invalid date.'
  if (f.to && !DATE_RE.test(f.to)) e.to = 'Invalid date.'
  if (!e.from && !e.to && f.from && f.to && f.from > f.to) e.to = '"To" must be on or after "From".'
  if (f.minPrice && !PRICE_RE.test(f.minPrice.trim())) e.minPrice = 'Enter a number.'
  if (f.maxPrice && !PRICE_RE.test(f.maxPrice.trim())) e.maxPrice = 'Enter a number.'
  if (!e.minPrice && !e.maxPrice && f.minPrice && f.maxPrice && Number(f.minPrice) > Number(f.maxPrice))
    e.maxPrice = 'Max must be at least min.'
  return e
}

/** Turns form values into API filters. Day boundaries are local time so "to" includes the whole day. */
export function toApiFilters(f: FilterForm): EventFilters {
  const out: EventFilters = {}
  if (f.name.trim()) out.name = f.name.trim()
  if (f.venue.trim()) out.venue = f.venue.trim()
  if (f.category) out.category = f.category
  if (f.from) out.from = new Date(`${f.from}T00:00:00`).toISOString()
  if (f.to) out.to = new Date(`${f.to}T23:59:59.999`).toISOString()
  if (f.minPrice.trim()) out.minPrice = f.minPrice.trim()
  if (f.maxPrice.trim()) out.maxPrice = f.maxPrice.trim()
  if (f.includePast) out.includePast = true
  return out
}

export function activeFilterCount(f: FilterForm): number {
  return Object.entries(f).filter(([, v]) => (typeof v === 'string' ? v.trim() !== '' : v)).length
}

export function sortEvents(events: EventItem[], sort: SortKey): EventItem[] {
  const copy = [...events]
  const time = (e: EventItem) => new Date(e.dateTime).getTime() || 0
  switch (sort) {
    case 'price-asc': return copy.sort((a, b) => a.price - b.price || time(a) - time(b))
    case 'price-desc': return copy.sort((a, b) => b.price - a.price || time(a) - time(b))
    case 'seats': return copy.sort((a, b) => b.seatsAvailable - a.seatsAvailable || time(a) - time(b))
    default: return copy.sort((a, b) => time(a) - time(b))
  }
}
