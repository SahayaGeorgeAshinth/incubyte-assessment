import { useEffect, useState, type FormEvent } from 'react'
import { eventsApi } from '../api'
import { ApiError, errorMessage } from '../api/client'
import type { Booking, EventItem } from '../types'
import { maxTicketsFor, totalFor, validateTickets } from '../lib/events'
import { formatDateTime, formatMoney } from '../lib/format'
import { Modal } from './Modal'

interface Props {
  event: EventItem | null
  onClose: () => void
  onBooked: (b: Booking) => void
  /** Called when the server says the event changed (sold out, started, gone) so the list can refresh. */
  onStale: () => void
}

export function BookingModal({ event, onClose, onBooked, onStale }: Props) {
  const [qty, setQty] = useState('1')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setQty('1')
    setError(null)
    setBusy(false)
  }, [event?.id])

  if (!event) return null
  const max = maxTicketsFor(event)
  const n = Number(qty)
  const validation = validateTickets(qty, event)
  const total = validation ? null : totalFor(event.price, n)

  const step = (delta: number) => {
    const current = /^\d+$/.test(qty) ? Number(qty) : 1
    setQty(String(Math.min(max, Math.max(1, current + delta))))
    setError(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (validation) {
      setError(validation)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const booking = await eventsApi.book(event.id, n)
      onBooked(booking)
    } catch (err) {
      setError(errorMessage(err))
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) onStale()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title={`Book: ${event.name}`} onClose={onClose} busy={busy}>
      <p className="text-sm text-slate-600">{formatDateTime(event.dateTime)} · {event.venue}</p>
      <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
        <div>
          <label htmlFor="tickets" className="label">Tickets</label>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary px-3" aria-label="Fewer tickets" onClick={() => step(-1)} disabled={busy || n <= 1}>−</button>
            <input id="tickets" className="input w-24 text-center text-lg font-semibold" inputMode="numeric" value={qty}
              aria-invalid={error || validation ? true : undefined} aria-describedby="tickets-help"
              onChange={(e) => { setQty(e.target.value.replace(/[^\d]/g, '').slice(0, 6)); setError(null) }} disabled={busy} />
            <button type="button" className="btn-secondary px-3" aria-label="More tickets" onClick={() => step(1)} disabled={busy || n >= max}>+</button>
          </div>
          <p id="tickets-help" className="mt-1 text-xs text-slate-500">
            {event.seatsAvailable} seat{event.seatsAvailable === 1 ? '' : 's'} left · up to {max} per booking
          </p>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
          <span className="text-sm text-slate-600">{/^\d+$/.test(qty) && n > 0 ? `${n} × ${formatMoney(event.price)}` : 'Total'}</span>
          <span className="text-xl font-bold" data-testid="booking-total">{total === null ? '—' : formatMoney(total)}</span>
        </div>
        {(error || (qty !== '' && validation)) && <p role="alert" className="text-sm text-rose-600">{error ?? validation}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !!validation}>{busy ? 'Booking…' : 'Confirm booking'}</button>
        </div>
      </form>
    </Modal>
  )
}
