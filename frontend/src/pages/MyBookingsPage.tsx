import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { bookingsApi } from '../api'
import { errorMessage, saveFile } from '../api/client'
import { ConfirmDialog } from '../components/Modal'
import { TicketModal } from '../components/TicketModal'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, ErrorState, PageHeader, SkeletonGrid } from '../components/ui'
import { DateBlock } from '../components/EventCard'
import { IconPin } from '../components/icons'
import { canCancel, hasStarted } from '../lib/events'
import { bookingRef, googleCalendarUrl } from '../lib/calendar'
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
  const [showing, setShowing] = useState<Booking | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)
  const toast = useToast()

  const addToCalendar = async (b: Booking) => {
    if (downloading) return
    setDownloading(b.id)
    try {
      saveFile(await bookingsApi.calendar(b.id), `tickethive-${b.event.code}.ics`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setDownloading(null)
    }
  }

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
      <PageHeader
        title="My bookings"
        description={bookings ? `${groups.upcoming.length} upcoming · ${formatMoney(spent)} in confirmed bookings` : undefined}
        action={<Link to="/" className="btn-secondary">Browse events</Link>}
      />

      <div role="tablist" aria-label="Booking status" className="mb-6 inline-flex rounded-lg bg-slate-100 p-1">
        {tabs.map((t) => (
          <button key={t.key} role="tab" type="button" aria-selected={tab === t.key}
            className={`min-h-9 rounded-md px-4 text-sm font-medium transition-colors ${tab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            onClick={() => setTab(t.key)}>
            {t.label} <span className="ml-1 text-slate-500 tabular-nums">{bookings ? groups[t.key].length : ''}</span>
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
            const googleUrl = googleCalendarUrl(b)
            return (
              <li key={b.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 gap-4">
                  <DateBlock iso={b.event.dateTime} muted={b.status === 'CANCELLED' || hasStarted(b.event)} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-semibold text-slate-900">{b.event.name}</h3>
                      {b.status === 'CANCELLED' ? <Badge tone="rose" dot>Cancelled</Badge> : hasStarted(b.event) ? <Badge dot>Attended</Badge> : <Badge tone="green" dot>Confirmed</Badge>}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600"><IconPin size={15} className="shrink-0 text-slate-400" /><span className="truncate">{b.event.venue}</span></p>
                    <p className="mt-1 text-xs text-slate-500">
                      {titleCase(b.event.category)} · Ref {bookingRef(b.id)} · Booked {formatDateTime(b.bookedAt)}{b.cancelledAt ? ` · Cancelled ${formatDateTime(b.cancelledAt)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-6 border-t border-slate-100 pt-4 sm:justify-end sm:border-0 sm:pt-0">
                  <div className="sm:text-right">
                    <p className="text-lg font-semibold text-slate-900 tabular-nums">{formatMoney(b.totalPrice)}</p>
                    <p className="text-xs text-slate-500">{b.tickets} ticket{b.tickets === 1 ? '' : 's'}</p>
                  </div>
                  {b.status === 'CONFIRMED' && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button type="button" className="btn-secondary" onClick={() => setShowing(b)}
                        aria-label={`Show ticket for ${b.event.name}`}>
                        Ticket
                      </button>
                      {googleUrl && (
                        <a href={googleUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary"
                          aria-label={`Add ${b.event.name} to Google Calendar`}>
                          Google Calendar
                        </a>
                      )}
                      <button type="button" className="btn-secondary" disabled={downloading === b.id}
                        onClick={() => addToCalendar(b)} aria-label={`Add ${b.event.name} to calendar`}>
                        {downloading === b.id ? 'Saving…' : 'Add to calendar'}
                      </button>
                      <button type="button" className="btn-secondary" disabled={!cancellable}
                        title={cancellable ? undefined : b.checkedInAt ? 'You have been checked in, so this booking can no longer be cancelled' : 'Bookings can only be cancelled before the event starts'}
                        onClick={() => setTarget(b)} aria-label={`Cancel booking for ${b.event.name}`}>
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <TicketModal booking={showing} onClose={() => setShowing(null)} />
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
