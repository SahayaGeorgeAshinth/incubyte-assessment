import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { bookingsApi } from '../api'
import { errorMessage } from '../api/client'
import { ConfirmDialog } from '../components/Modal'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, ErrorState, SkeletonGrid } from '../components/ui'
import { canCancel, hasStarted } from '../lib/events'
import { formatDateTime, formatMoney, titleCase } from '../lib/format'
import type { Booking } from '../types'

type Tab = 'upcoming' | 'past' | 'cancelled'

export function groupBookings(list: Booking[], now: number = Date.now()): Record<Tab, Booking[]> {
  const out: Record<Tab, Booking[]> = { upcoming: [], past: [], cancelled: [] }
  for (const b of list) {
    if (b.status === 'CANCELLED') out.cancelled.push(b)
    else if (hasStarted(b.event, now)) out.past.push(b)
    else out.upcoming.push(b)
  }
  out.upcoming.sort((a, b) => new Date(a.event.dateTime).getTime() - new Date(b.event.dateTime).getTime())
  return out
}

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [target, setTarget] = useState<Booking | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  useEffect(() => {
    const ctrl = new AbortController()
    setError(null)
    bookingsApi
      .mine(ctrl.signal)
      .then((list) => setBookings(Array.isArray(list) ? list.filter((b) => b && b.event) : []))
      .catch((err) => { if (!ctrl.signal.aborted) setError(errorMessage(err)) })
    return () => ctrl.abort()
  }, [reload])

  const groups = useMemo(() => groupBookings(bookings ?? []), [bookings])
  const spent = useMemo(() => groups.upcoming.concat(groups.past).reduce((s, b) => s + b.totalPrice, 0), [groups])
  const refresh = useCallback(() => setReload((r) => r + 1), [])

  const confirmCancel = async () => {
    if (!target || busy) return
    setBusy(true)
    try {
      const updated = await bookingsApi.cancel(target.id)
      setBookings((list) => list?.map((b) => (b.id === target.id ? { ...b, ...updated, event: updated.event ?? b.event } : b)) ?? null)
      toast.success(`Cancelled ${target.tickets} ticket${target.tickets === 1 ? '' : 's'} for ${target.event.name}.`)
      setTarget(null)
    } catch (err) {
      toast.error(errorMessage(err))
      setTarget(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'past', label: 'Past' },
    { key: 'cancelled', label: 'Cancelled' },
  ]
  const list = groups[tab]

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My bookings</h1>
          {bookings && <p className="mt-1 text-sm text-slate-600">{groups.upcoming.length} upcoming · {formatMoney(spent)} on active bookings</p>}
        </div>
        <Link to="/" className="btn-secondary">Browse events</Link>
      </div>

      <div role="tablist" aria-label="Booking status" className="mb-6 inline-flex rounded-xl bg-slate-100 p-1">
        {tabs.map((t) => (
          <button key={t.key} role="tab" type="button" aria-selected={tab === t.key}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === t.key ? 'bg-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            onClick={() => setTab(t.key)}>
            {t.label} <span className="text-slate-400">{bookings ? groups[t.key].length : ''}</span>
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : !bookings ? (
        <SkeletonGrid count={3} />
      ) : list.length === 0 ? (
        <EmptyState
          title={tab === 'upcoming' ? 'No upcoming bookings' : tab === 'past' ? 'No past bookings' : 'No cancelled bookings'}
          body={tab === 'upcoming' ? 'When you book tickets they will show up here.' : undefined}
          action={tab === 'upcoming' ? <Link to="/" className="btn-primary">Find an event</Link> : undefined}
        />
      ) : (
        <ul className="space-y-3" role="tabpanel">
          {list.map((b) => {
            const cancellable = canCancel(b)
            return (
              <li key={b.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-semibold">{b.event.name}</h3>
                    {b.status === 'CANCELLED' ? <Badge tone="rose">Cancelled</Badge> : hasStarted(b.event) ? <Badge>Attended</Badge> : <Badge tone="green">Confirmed</Badge>}
                    <Badge tone="indigo">{titleCase(b.event.category)}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">📅 {formatDateTime(b.event.dateTime)} · 📍 {b.event.venue}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Booked {formatDateTime(b.bookedAt)}{b.cancelledAt ? ` · cancelled ${formatDateTime(b.cancelledAt)}` : ''} · Ref {b.id.slice(0, 8).toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-6 sm:justify-end">
                  <div className="text-right">
                    <p className="text-sm text-slate-500">{b.tickets} ticket{b.tickets === 1 ? '' : 's'}</p>
                    <p className="text-lg font-bold">{formatMoney(b.totalPrice)}</p>
                  </div>
                  {b.status === 'CONFIRMED' && (
                    <button type="button" className="btn-secondary text-rose-700" disabled={!cancellable}
                      title={cancellable ? undefined : 'Bookings can only be cancelled before the event starts'}
                      onClick={() => setTarget(b)} aria-label={`Cancel booking for ${b.event.name}`}>
                      Cancel
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!target}
        title="Cancel this booking?"
        body={target && <>You are cancelling {target.tickets} ticket{target.tickets === 1 ? '' : 's'} for <strong>{target.event.name}</strong>. The seats go back on sale and this can't be undone.</>}
        confirmLabel="Cancel booking"
        onConfirm={confirmCancel}
        onClose={() => !busy && setTarget(null)}
        busy={busy}
      />
    </div>
  )
}
