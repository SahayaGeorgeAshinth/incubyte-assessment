import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { eventsApi } from '../api'
import { errorMessage } from '../api/client'
import { BookingModal } from '../components/BookingModal'
import { EventCard } from '../components/EventCard'
import { useToast } from '../components/Toast'
import { EmptyState, ErrorState, SkeletonGrid } from '../components/ui'
import { activeFilterCount, EMPTY_FILTERS, filtersFromParams, filtersToParams, sortEvents, toApiFilters, validateFilters, type FilterForm, type SortKey } from '../lib/filters'
import { titleCase } from '../lib/format'
import { useDebounced } from '../lib/useDebounced'
import { CATEGORIES, type EventItem } from '../types'

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'date', label: 'Soonest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'seats', label: 'Most seats left' },
]

export function EventsPage() {
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState<FilterForm>(() => filtersFromParams(params))
  const sort = (SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : 'date') as SortKey
  const [events, setEvents] = useState<EventItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [booking, setBooking] = useState<EventItem | null>(null)
  const [showFilters, setShowFilters] = useState(() => activeFilterCount(filtersFromParams(params)) > 0)
  const toast = useToast()

  const debounced = useDebounced(form, 350)
  const errors = useMemo(() => validateFilters(form), [form])
  const debouncedErrors = useMemo(() => validateFilters(debounced), [debounced])
  const apiFilters = useMemo(() => JSON.stringify(toApiFilters(debounced)), [debounced])

  // Keep the URL shareable.
  useEffect(() => {
    setParams(filtersToParams(debounced, sort), { replace: true })
  }, [debounced, sort, setParams])

  useEffect(() => {
    if (Object.keys(debouncedErrors).length > 0) return
    const ctrl = new AbortController()
    setError(null)
    eventsApi
      .search(JSON.parse(apiFilters), ctrl.signal)
      .then((list) => setEvents(Array.isArray(list) ? list : []))
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err))
      })
    return () => ctrl.abort()
  }, [apiFilters, debouncedErrors, reload])

  const refresh = useCallback(() => setReload((r) => r + 1), [])
  const update = <K extends keyof FilterForm>(key: K, value: FilterForm[K]) => setForm((f) => ({ ...f, [key]: value }))
  const count = activeFilterCount(form)
  const sorted = useMemo(() => (events ? sortEvents(events, sort) : null), [events, sort])
  const loading = events === null && !error

  return (
    <div>
      <section className="mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 px-6 py-10 text-white sm:px-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Find your next event</h1>
        <p className="mt-2 max-w-xl text-indigo-100">Concerts, conferences, sports and theatre. Pick your seats in seconds.</p>
        <div className="mt-6 flex max-w-2xl flex-col gap-2 sm:flex-row">
          <label htmlFor="q" className="sr-only">Search events by name</label>
          <input id="q" type="search" placeholder="Search by event name…" className="input flex-1 border-0 py-3 text-base text-slate-900"
            value={form.name} onChange={(e) => update('name', e.target.value)} maxLength={100} />
          <button type="button" className="btn bg-white/15 py-3 text-white ring-1 ring-white/30 hover:bg-white/25" aria-expanded={showFilters} aria-controls="filters"
            onClick={() => setShowFilters((s) => !s)}>
            Filters{count > (form.name ? 1 : 0) ? ` (${count - (form.name ? 1 : 0)})` : ''}
          </button>
        </div>
      </section>

      {showFilters && (
        <section id="filters" aria-label="Filters" className="card mb-6 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="f-venue" className="label">Venue</label>
            <input id="f-venue" className="input" value={form.venue} maxLength={100} onChange={(e) => update('venue', e.target.value)} placeholder="Any venue" />
          </div>
          <div>
            <label htmlFor="f-category" className="label">Category</label>
            <select id="f-category" className="input" value={form.category} onChange={(e) => update('category', e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-from" className="label">From</label>
            <input id="f-from" type="date" className="input" value={form.from} onChange={(e) => update('from', e.target.value)} aria-invalid={errors.from ? true : undefined} />
            {errors.from && <p className="mt-1 text-xs text-rose-600">{errors.from}</p>}
          </div>
          <div>
            <label htmlFor="f-to" className="label">To</label>
            <input id="f-to" type="date" className="input" value={form.to} min={form.from || undefined} onChange={(e) => update('to', e.target.value)} aria-invalid={errors.to ? true : undefined} />
            {errors.to && <p className="mt-1 text-xs text-rose-600">{errors.to}</p>}
          </div>
          <div>
            <label htmlFor="f-min" className="label">Min price</label>
            <input id="f-min" inputMode="decimal" className="input" value={form.minPrice} placeholder="0" onChange={(e) => update('minPrice', e.target.value)} aria-invalid={errors.minPrice ? true : undefined} />
            {errors.minPrice && <p className="mt-1 text-xs text-rose-600">{errors.minPrice}</p>}
          </div>
          <div>
            <label htmlFor="f-max" className="label">Max price</label>
            <input id="f-max" inputMode="decimal" className="input" value={form.maxPrice} placeholder="Any" onChange={(e) => update('maxPrice', e.target.value)} aria-invalid={errors.maxPrice ? true : undefined} />
            {errors.maxPrice && <p className="mt-1 text-xs text-rose-600">{errors.maxPrice}</p>}
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
            <input type="checkbox" className="size-4 rounded border-slate-300 text-indigo-600" checked={form.includePast} onChange={(e) => update('includePast', e.target.checked)} />
            Include past events
          </label>
          <div className="self-end">
            <button type="button" className="btn-ghost w-full" onClick={() => setForm(EMPTY_FILTERS)} disabled={count === 0}>Clear all filters</button>
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600" aria-live="polite">
          {sorted ? `${sorted.length} event${sorted.length === 1 ? '' : 's'}` : ''}
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-sm text-slate-600">Sort</label>
          <select id="sort" className="input w-auto py-1.5" value={sort}
            onChange={(e) => setParams(filtersToParams(debounced, e.target.value as SortKey), { replace: true })}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : loading ? (
        <SkeletonGrid />
      ) : sorted && sorted.length === 0 ? (
        count > 0 ? (
          <EmptyState title="No events match your filters" body="Try a different name, a wider date range or a different price range."
            action={<button type="button" className="btn-secondary" onClick={() => setForm(EMPTY_FILTERS)}>Clear filters</button>} />
        ) : (
          <EmptyState title="No upcoming events yet" body="New events appear here as soon as they are announced. Check back soon." />
        )
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sorted!.map((ev) => <EventCard key={ev.id} event={ev} onBook={setBooking} />)}
        </div>
      )}

      <BookingModal
        event={booking}
        onClose={() => setBooking(null)}
        onStale={refresh}
        onBooked={(b) => {
          setBooking(null)
          toast.success(`Booked ${b.tickets} ticket${b.tickets === 1 ? '' : 's'} for ${b.event?.name ?? 'your event'}.`)
          refresh()
        }}
      />
    </div>
  )
}
