import { useCallback, useEffect, useMemo, useState } from 'react'
import { eventsApi } from '../api'
import { errorMessage } from '../api/client'
import { availabilityLabel } from '../components/EventCard'
import { AddSeatsModal, EventFormModal } from '../components/EventFormModal'
import { AttendeesModal } from '../components/AttendeesModal'
import { CheckInModal } from '../components/CheckInModal'
import { ConfirmDialog } from '../components/Modal'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui'
import { IconPlus } from '../components/icons'
import { availability, hasStarted } from '../lib/events'
import { formatDateTime, formatPrice, titleCase } from '../lib/format'
import type { EventItem } from '../types'

export function AdminPage() {
  const [events, setEvents] = useState<EventItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [query, setQuery] = useState('')
  const [showPast, setShowPast] = useState(false)
  const [editing, setEditing] = useState<EventItem | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [seatsFor, setSeatsFor] = useState<EventItem | null>(null)
  const [deleting, setDeleting] = useState<EventItem | null>(null)
  const [attendeesFor, setAttendeesFor] = useState<EventItem | null>(null)
  const [checkInFor, setCheckInFor] = useState<EventItem | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  useEffect(() => {
    const ctrl = new AbortController()
    setError(null)
    eventsApi
      .search({ includePast: true }, ctrl.signal)
      .then((list) => setEvents(Array.isArray(list) ? list : []))
      .catch((err) => { if (!ctrl.signal.aborted) setError(errorMessage(err)) })
    return () => ctrl.abort()
  }, [reload])

  const refresh = useCallback(() => setReload((r) => r + 1), [])
  const upsert = (e: EventItem) => setEvents((list) => {
    if (!list) return [e]
    return list.some((x) => x.id === e.id) ? list.map((x) => (x.id === e.id ? e : x)) : [...list, e]
  })

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (events ?? [])
      .filter((e) => showPast || !hasStarted(e))
      .filter((e) => !q || e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q))
      .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime())
  }, [events, query, showPast])

  const stats = useMemo(() => {
    const list = events ?? []
    const upcoming = list.filter((e) => !hasStarted(e))
    return {
      upcoming: upcoming.length,
      soldOut: upcoming.filter((e) => e.seatsAvailable <= 0).length,
      seats: upcoming.reduce((s, e) => s + e.seatsAvailable, 0),
    }
  }, [events])

  const confirmDelete = async () => {
    if (!deleting || busy) return
    setBusy(true)
    try {
      await eventsApi.remove(deleting.id)
      setEvents((list) => list?.filter((e) => e.id !== deleting.id) ?? null)
      toast.success(`Deleted ${deleting.name}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Manage events"
        description="Create, edit and remove events, and add seats."
        action={<button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true) }}><IconPlus size={16} />New event</button>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Upcoming events', value: stats.upcoming },
          { label: 'Sold out', value: stats.soldOut },
          { label: 'Seats on sale', value: stats.seats.toLocaleString() },
        ].map((s) => (
          <div key={s.label} className="card p-5">
            <p className="text-sm font-medium text-slate-600">{s.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{events ? s.value : '—'}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label htmlFor="admin-q" className="sr-only">Filter events</label>
        <input id="admin-q" type="search" className="input sm:max-w-xs" placeholder="Filter by name, code or venue" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="size-4" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> Show past events
        </label>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : !events ? (
        <div className="py-10 text-center"><Spinner label="Loading events" /></div>
      ) : visible.length === 0 ? (
        <EmptyState title={events.length ? 'No events match' : 'No events yet'} body={events.length ? undefined : 'Create your first event to start selling tickets.'} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Event</th>
                <th scope="col" className="px-4 py-3">When</th>
                <th scope="col" className="px-4 py-3">Price</th>
                <th scope="col" className="px-4 py-3">Seats</th>
                <th scope="col" className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((e) => {
                const a = availability(e)
                const label = availabilityLabel(a, e.seatsAvailable)
                const past = a === 'started'
                return (
                  <tr key={e.id} className={past ? 'text-slate-500' : 'hover:bg-slate-50/60'}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{e.name}</p>
                      <p className="text-xs text-slate-500"><span className="font-mono">{e.code}</span> · {titleCase(e.category)} · {e.venue}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{formatDateTime(e.dateTime)}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{formatPrice(e.price)}</td>
                    <td className="whitespace-nowrap px-4 py-3"><Badge tone={label.tone} dot>{past ? 'Ended' : a === 'sold-out' ? 'Sold out' : e.seatsAvailable.toLocaleString()}</Badge></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button type="button" className="btn-ghost px-3" onClick={() => setAttendeesFor(e)} aria-label={`Attendees for ${e.name}`}>Attendees</button>
                        <button type="button" className="btn-ghost px-3" onClick={() => setCheckInFor(e)} aria-label={`Check in guests for ${e.name}`}>Check-in</button>
                        <button type="button" className="btn-ghost px-3" disabled={past} onClick={() => setSeatsFor(e)} aria-label={`Add seats to ${e.name}`}>+ Seats</button>
                        <button type="button" className="btn-ghost px-3" onClick={() => { setEditing(e); setFormOpen(true) }} aria-label={`Edit ${e.name}`}>Edit</button>
                        <button type="button" className="btn-ghost px-3 text-rose-700 hover:bg-rose-50 hover:text-rose-800" onClick={() => setDeleting(e)} aria-label={`Delete ${e.name}`}>Delete</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <EventFormModal open={formOpen} event={editing} onClose={() => setFormOpen(false)}
        onSaved={(ev, created) => { upsert(ev); setFormOpen(false); toast.success(created ? `Created ${ev.name}.` : `Saved ${ev.name}.`) }} />
      <AddSeatsModal event={seatsFor} onClose={() => setSeatsFor(null)}
        onSaved={(ev) => { upsert(ev); setSeatsFor(null); toast.success(`${ev.name} now has ${ev.seatsAvailable.toLocaleString()} seats.`) }} />
      <AttendeesModal event={attendeesFor} onClose={() => setAttendeesFor(null)} />
      <CheckInModal event={checkInFor} onClose={() => setCheckInFor(null)} />
      <ConfirmDialog open={!!deleting} title="Delete this event?" busy={busy} confirmLabel="Delete event"
        body={deleting && <>This permanently removes <strong>{deleting.name}</strong> ({deleting.code}). Events with confirmed upcoming bookings can't be deleted.</>}
        onConfirm={confirmDelete} onClose={() => !busy && setDeleting(null)} />
    </div>
  )
}
