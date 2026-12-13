import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { eventsApi, waitlistApi } from '../api'
import { errorMessage } from '../api/client'
import { BookingModal } from '../components/BookingModal'
import { EventCard } from '../components/EventCard'
import { useToast } from '../components/Toast'
import { EmptyState, ErrorState, PageHeader, SkeletonGrid } from '../components/ui'
import { IconSearch, IconSliders, IconX } from '../components/icons'
import { activeFilterCount, EMPTY_FILTERS, filtersFromParams, filtersToParams, sortEvents, toApiFilters, validateFilters, type FilterForm, type SortKey } from '../lib/filters'
import { formatMoney, titleCase } from '../lib/format'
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
  // eventId -> your place in line. Loaded quietly: the events list works without it.
  const [places, setPlaces] = useState<Record<string, number>>({})
  const [waitBusy, setWaitBusy] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    waitlistApi
      .mine(ctrl.signal)
      .then((list) => {
        if (Array.isArray(list)) setPlaces(Object.fromEntries(list.map((p) => [p.eventId, p.position])))
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [reload])

  const joinWaitlist = async (ev: EventItem) => {
    setWaitBusy(ev.id)
    try {
      const place = await waitlistApi.join(ev.id)
      setPlaces((p) => ({ ...p, [ev.id]: place.position }))
      toast.success(`You're on the waitlist for ${ev.name}. If seats free up, they go back on sale here.`)
    } catch (err) {
      toast.error(errorMessage(err))
      refresh()
    } finally {
      setWaitBusy(null)
    }
  }

  const leaveWaitlist = async (ev: EventItem) => {
    setWaitBusy(ev.id)
    try {
      await waitlistApi.leave(ev.id)
      setPlaces(({ [ev.id]: _gone, ...rest }) => rest)
      toast.info(`You've left the waitlist for ${ev.name}.`)
    } catch (err) {
      toast.error(errorMessage(err))
      refresh()
    } finally {
      setWaitBusy(null)
    }
  }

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
  const extraCount = count - (form.name.trim() ? 1 : 0)
  const chips = filterChips(form, setForm)
  const sorted = useMemo(() => (events ? sortEvents(events, sort) : null), [events, sort])
  const loading = events === null && !error

  return (
    <div>
      <PageHeader title="Find your next event" description="Concerts, conferences, sports and theatre. Book in a few taps." />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="q" className="sr-only">Search events by name</label>
          <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input id="q" type="search" placeholder="Search by event name" className="input pl-10"
            value={form.name} onChange={(e) => update('name', e.target.value)} maxLength={100} />
        </div>
        <button type="button" className={showFilters ? 'btn-secondary bg-slate-100' : 'btn-secondary'} aria-expanded={showFilters} aria-controls="filters"
          onClick={() => setShowFilters((s) => !s)}>
          <IconSliders size={16} />
          Filters{extraCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-indigo-600 text-[11px] text-white tabular-nums">{extraCount}</span>}
        </button>
      </div>

      {showFilters && (
        <section id="filters" aria-label="Filters" className="card mt-3 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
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
            {errors.from && <p className="mt-1.5 text-xs text-rose-700">{errors.from}</p>}
          </div>
          <div>
            <label htmlFor="f-to" className="label">To</label>
            <input id="f-to" type="date" className="input" value={form.to} min={form.from || undefined} onChange={(e) => update('to', e.target.value)} aria-invalid={errors.to ? true : undefined} />
            {errors.to && <p className="mt-1.5 text-xs text-rose-700">{errors.to}</p>}
          </div>
          <div>
            <label htmlFor="f-min" className="label">Min price</label>
            <input id="f-min" inputMode="decimal" className="input" value={form.minPrice} placeholder="0" onChange={(e) => update('minPrice', e.target.value)} aria-invalid={errors.minPrice ? true : undefined} />
            {errors.minPrice && <p className="mt-1.5 text-xs text-rose-700">{errors.minPrice}</p>}
          </div>
          <div>
            <label htmlFor="f-max" className="label">Max price</label>
            <input id="f-max" inputMode="decimal" className="input" value={form.maxPrice} placeholder="Any" onChange={(e) => update('maxPrice', e.target.value)} aria-invalid={errors.maxPrice ? true : undefined} />
            {errors.maxPrice && <p className="mt-1.5 text-xs text-rose-700">{errors.maxPrice}</p>}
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

      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Active filters">
          {chips.map((c) => (
            <li key={c.key}>
              <button type="button" onClick={c.clear} aria-label={`Remove filter ${c.label}`}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-1 pr-2 pl-3 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50">
                {c.label}<IconX size={14} className="text-slate-500" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-700" aria-live="polite">
          {sorted ? `${sorted.length} event${sorted.length === 1 ? '' : 's'}` : ''}
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-sm text-slate-600">Sort</label>
          <select id="sort" className="input w-auto" value={sort}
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
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {sorted!.map((ev) => (
            <EventCard key={ev.id} event={ev} onBook={setBooking}
              waitlist={{ position: places[ev.id], busy: waitBusy === ev.id, onJoin: joinWaitlist, onLeave: leaveWaitlist }} />
          ))}
        </div>
      )}

      <BookingModal
        event={booking}
        onClose={() => setBooking(null)}
        onStale={refresh}
        onBooked={(b) => {
          setBooking(null)
          const saved = b.discount && b.discount > 0 ? ` You saved ${formatMoney(b.discount)}.` : ''
          toast.success(`Booked ${b.tickets} ticket${b.tickets === 1 ? '' : 's'} for ${b.event?.name ?? 'your event'}.${saved}`)
          refresh()
        }}
      />
    </div>
  )
}

const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** Removable chips for every active filter except the name search (it has its own box). */
function filterChips(f: FilterForm, set: (u: (f: FilterForm) => FilterForm) => void) {
  const clear = (...keys: (keyof FilterForm)[]) => () => set((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, EMPTY_FILTERS[k]])) }))
  const out: { key: string; label: string; clear: () => void }[] = []
  if (f.venue.trim()) out.push({ key: 'venue', label: `Venue: ${f.venue.trim()}`, clear: clear('venue') })
  if (f.category) out.push({ key: 'category', label: titleCase(f.category), clear: clear('category') })
  if (f.from || f.to) {
    const label = f.from && f.to ? `${fmtDay(f.from)} – ${fmtDay(f.to)}` : f.from ? `From ${fmtDay(f.from)}` : `Until ${fmtDay(f.to)}`
    out.push({ key: 'dates', label, clear: clear('from', 'to') })
  }
  if (f.minPrice.trim() || f.maxPrice.trim()) {
    const m = (v: string) => formatMoney(Number(v))
    const label = f.minPrice && f.maxPrice ? `${m(f.minPrice)} – ${m(f.maxPrice)}` : f.minPrice ? `From ${m(f.minPrice)}` : `Up to ${m(f.maxPrice)}`
    out.push({ key: 'price', label, clear: clear('minPrice', 'maxPrice') })
  }
  if (f.includePast) out.push({ key: 'past', label: 'Including past', clear: clear('includePast') })
  return out
}
