import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../api'
import { errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { ErrorState, Spinner } from '../components/ui'
import { formatDateTime } from '../lib/format'
import type { CheckInResponse, TicketLookup } from '../types'

const seats = (n: number) => `${n} ticket${n === 1 ? '' : 's'}`
const guests = (n: number) => `${n} guest${n === 1 ? '' : 's'}`

/**
 * Where a ticket's QR link lands. Door staff see whose ticket it is and for which event,
 * then check the guest in with one press; opening the page never checks anyone in.
 */
export function TicketCheckInPage() {
  const { bookingId = '' } = useParams()
  const { isAdmin } = useAuth()
  if (!isAdmin) return <GuestNotice />
  return <DoorTicket key={bookingId} bookingId={bookingId} />
}

function GuestNotice() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">This is a TicketHive ticket</h1>
      <p className="mt-2 text-slate-600">Show it to the staff at the door. They check you in from their own phone or scanner.</p>
      <Link to="/bookings" className="btn-primary mt-6">Go to my bookings</Link>
    </div>
  )
}

function DoorTicket({ bookingId }: { bookingId: string }) {
  const [data, setData] = useState<TicketLookup | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<CheckInResponse | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    const ctrl = new AbortController()
    adminApi
      .ticket(bookingId, ctrl.signal)
      .then(setData)
      .catch((err) => { if (!ctrl.signal.aborted) setLoadError(errorMessage(err)) })
    return () => ctrl.abort()
  }, [bookingId])

  if (loadError) return <ErrorState message={loadError} />
  if (!data) return <div className="py-16 text-center"><Spinner label="Opening ticket" /></div>

  const { ticket, event } = data
  const checkedInAt = outcome ? outcome.ticket.checkedInAt : ticket.checkedInAt
  const refused = ticket.status === 'CANCELLED'
    ? 'This booking was cancelled'
    : event.cancelledAt ? `${event.name} was cancelled` : null

  const run = async (request: () => Promise<CheckInResponse>) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setActionError(null)
    try {
      setOutcome(await request())
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const checkIn = () => run(() => adminApi.checkIn(event.id, ticket.bookingId))
  const undo = () => run(() => adminApi.undoCheckIn(event.id, ticket.bookingId))

  return (
    <section aria-label={`Ticket ${ticket.ref}`} className="card mx-auto max-w-md p-6">
      <p className="text-xs uppercase tracking-wide text-slate-500">Ticket</p>
      <h1 className="font-mono text-2xl font-semibold tracking-widest text-slate-900">{ticket.ref}</h1>

      <dl className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-sm">
        <div className="col-span-2"><dt className="text-xs text-slate-500">Guest</dt><dd className="font-medium text-slate-900">{ticket.name}</dd><dd className="text-slate-600">{ticket.email}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-slate-500">Event</dt><dd className="font-medium text-slate-900">{event.name}</dd></div>
        <div><dt className="text-xs text-slate-500">When</dt><dd className="font-medium text-slate-900">{formatDateTime(event.dateTime)}</dd></div>
        <div><dt className="text-xs text-slate-500">Seats</dt><dd className="font-medium text-slate-900">{seats(ticket.tickets)}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-slate-500">Venue</dt><dd className="font-medium text-slate-900">{event.venue}</dd></div>
      </dl>

      <div className="mt-5 space-y-3" aria-live="polite">
        {refused ? (
          <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{refused}</p>
        ) : outcome?.result === 'CHECKED_IN' ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-4 py-3">
            <p role="status" className="text-sm font-medium text-emerald-900">{`Checked in: ${ticket.name}, ${seats(ticket.tickets)}`}</p>
            <button type="button" className="btn-ghost shrink-0 px-3 text-sm" disabled={busy} onClick={undo}
              aria-label={`Undo check-in for ${ticket.name}`}>Undo</button>
          </div>
        ) : checkedInAt ? (
          <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            {`Already checked in at ${formatDateTime(checkedInAt)}`}
          </p>
        ) : (
          <>
            {outcome?.result === 'NOT_CHECKED_IN' && (
              <p role="status" className="rounded-lg bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800">{`Check-in undone for ${ticket.name}`}</p>
            )}
            <button type="button" className="btn-primary w-full" disabled={busy} onClick={checkIn}>
              {busy ? 'Checking…' : `Check in ${guests(ticket.tickets)}`}
            </button>
          </>
        )}
        {actionError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{actionError}</p>
        )}
        {outcome && (
          <p className="text-sm text-slate-600 tabular-nums">{`${outcome.totals.checkedInTickets} of ${seats(outcome.totals.totalTickets)} checked in for ${event.name}`}</p>
        )}
      </div>
    </section>
  )
}
