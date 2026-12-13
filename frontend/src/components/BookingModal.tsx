import { useEffect, useRef, useState, type FormEvent } from 'react'
import { eventsApi } from '../api'
import { ApiError, errorMessage } from '../api/client'
import type { Booking, EventItem } from '../types'
import { discountFor, maxTicketsFor, totalFor, validateTickets } from '../lib/events'
import { formatDateTime, formatMoney } from '../lib/format'
import { Modal } from './Modal'
import { DateBlock } from './EventCard'
import { IconMinus, IconPlus } from './icons'
import { newRequestKey } from '../lib/ids'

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
  // One key per booking request: a retry of the same request reuses it, so a lost response never books twice.
  const attempt = useRef<{ key: string; tickets: number; promo?: string } | null>(null)
  const [promoInput, setPromoInput] = useState('')
  const [promo, setPromo] = useState<{ code: string; percentOff: number } | null>(null)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    setQty('1')
    setError(null)
    setBusy(false)
    setPromoInput('')
    setPromo(null)
    setPromoError(null)
    attempt.current = null
  }, [event?.id])

  if (!event) return null
  const max = maxTicketsFor(event)
  const n = Number(qty)
  const validation = validateTickets(qty, event)
  const subtotal = validation ? null : totalFor(event.price, n)
  const discount = subtotal !== null && promo ? discountFor(event.price, n, promo.percentOff) : null
  const total = subtotal === null ? null : Math.round((subtotal - (discount ?? 0)) * 100) / 100

  const applyPromo = async () => {
    const code = promoInput.trim()
    if (!code || checking || busy) return
    setChecking(true)
    setPromoError(null)
    try {
      const quote = await eventsApi.promoCheck(event.id, code, validation ? 1 : n)
      setPromo({ code: quote.code, percentOff: quote.percentOff })
      setPromoInput('')
    } catch (err) {
      setPromoError(errorMessage(err))
    } finally {
      setChecking(false)
    }
  }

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
      const code = promo?.code
      if (!attempt.current || attempt.current.tickets !== n || attempt.current.promo !== code) {
        attempt.current = { key: newRequestKey(), tickets: n, promo: code }
      }
      const booking = await eventsApi.book(event.id, n, attempt.current.key, code)
      attempt.current = null
      onBooked(booking)
    } catch (err) {
      setError(errorMessage(err))
      // The code stopped working (expired, used up, switched off): drop it so the price shown is real.
      if (err instanceof ApiError && err.status === 400 && promo) setPromo(null)
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) onStale()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title={event.name} onClose={onClose} busy={busy}>
      <div className="flex gap-3 rounded-lg bg-slate-50 p-3">
        <DateBlock iso={event.dateTime} />
        <div className="min-w-0 text-sm">
          <p className="font-medium text-slate-900">{formatDateTime(event.dateTime)}</p>
          <p className="truncate text-slate-600">{event.venue}</p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
        <div>
          <label htmlFor="tickets" className="label">Tickets</label>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary w-11 px-0" aria-label="Fewer tickets" onClick={() => step(-1)} disabled={busy || n <= 1}><IconMinus size={16} /></button>
            <input id="tickets" className="input w-20 text-center text-base font-semibold tabular-nums" inputMode="numeric" value={qty}
              aria-invalid={error || validation ? true : undefined} aria-describedby="tickets-help"
              onChange={(e) => { setQty(e.target.value.replace(/[^\d]/g, '').slice(0, 6)); setError(null) }} disabled={busy} />
            <button type="button" className="btn-secondary w-11 px-0" aria-label="More tickets" onClick={() => step(1)} disabled={busy || n >= max}><IconPlus size={16} /></button>
          </div>
          <p id="tickets-help" className="mt-1 text-xs text-slate-500">
            {event.seatsAvailable} seat{event.seatsAvailable === 1 ? '' : 's'} left · up to {max} per booking
          </p>
        </div>
        <div>
          {promo ? (
            <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-sm">
              <span className="font-medium text-emerald-800">{promo.code} · {promo.percentOff}% off</span>
              <button type="button" className="text-xs font-medium text-emerald-800 underline" disabled={busy}
                onClick={() => { setPromo(null); setError(null) }} aria-label={`Remove promo code ${promo.code}`}>Remove</button>
            </div>
          ) : (
            <>
              <label htmlFor="promo" className="label">Promo code</label>
              <div className="flex gap-2">
                <input id="promo" className="input uppercase" value={promoInput} maxLength={32} autoComplete="off" disabled={busy}
                  aria-invalid={promoError ? true : undefined} aria-describedby={promoError ? 'promo-error' : undefined}
                  onChange={(e) => { setPromoInput(e.target.value); setPromoError(null) }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void applyPromo() } }} />
                <button type="button" className="btn-secondary" onClick={() => void applyPromo()} disabled={busy || checking || !promoInput.trim()}>
                  {checking ? 'Checking…' : 'Apply'}
                </button>
              </div>
              {promoError && <p id="promo-error" className="mt-1.5 text-xs text-rose-700">{promoError}</p>}
            </>
          )}
        </div>
        <div className="space-y-1 border-t border-slate-200 pt-4">
          {discount !== null && (
            <div className="flex items-center justify-between text-sm text-emerald-700">
              <span>Discount</span>
              <span className="tabular-nums" data-testid="booking-discount">−{formatMoney(discount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-600">{/^\d+$/.test(qty) && n > 0 ? `${n} × ${formatMoney(event.price)}` : 'Total'}</span>
            <span className="text-xl font-semibold tabular-nums" data-testid="booking-total">{total === null ? '—' : formatMoney(total)}</span>
          </div>
        </div>
        {(error || (qty !== '' && validation)) && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error ?? validation}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !!validation}>{busy ? 'Booking…' : 'Confirm booking'}</button>
        </div>
      </form>
    </Modal>
  )
}
