import { useRef, useState, type FormEvent } from 'react'
import { adminApi } from '../api'
import { errorMessage } from '../api/client'
import { formatDateTime } from '../lib/format'
import type { CheckInResponse, EventItem } from '../types'
import { Modal } from './Modal'

type Outcome = { kind: 'result'; data: CheckInResponse } | { kind: 'error'; message: string }

const guests = (n: number) => `${n} ticket${n === 1 ? '' : 's'}`

/**
 * The door screen for one event. A USB or Bluetooth scanner types the QR code and
 * presses Enter, so the box is cleared and refocused after every successful scan.
 */
export function CheckInModal({ event, onClose }: { event: EventItem | null; onClose: () => void }) {
  if (!event) return null
  return <CheckInDialog key={event.id} event={event} onClose={onClose} />
}

function CheckInDialog({ event, onClose }: { event: EventItem; onClose: () => void }) {
  const [code, setCode] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [totals, setTotals] = useState<CheckInResponse['totals'] | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const input = useRef<HTMLInputElement>(null)

  const refocus = (select = false) => {
    // After the render that re-enables the box.
    setTimeout(() => {
      input.current?.focus()
      if (select) input.current?.select()
    })
  }

  const run = async (request: () => Promise<CheckInResponse>, clearOnSuccess: boolean) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      const data = await request()
      setOutcome({ kind: 'result', data })
      setTotals(data.totals)
      if (clearOnSuccess) setCode('')
      refocus()
    } catch (err) {
      setOutcome({ kind: 'error', message: errorMessage(err) })
      refocus(true)
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (inFlight.current) return
    const value = code.trim()
    if (!value) {
      setOutcome({ kind: 'error', message: 'Enter or scan a ticket code' })
      refocus()
      return
    }
    void run(() => adminApi.checkIn(event.id, value), true)
  }

  const undo = (bookingId: string) => run(() => adminApi.undoCheckIn(event.id, bookingId), false)

  return (
    <Modal open title={`Check-in: ${event.name}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate>
        <label htmlFor="checkin-code" className="label">Ticket code</label>
        <div className="flex gap-2">
          <input id="checkin-code" ref={input} data-autofocus className="input font-mono" value={code} maxLength={100}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} readOnly={busy}
            placeholder="Scan the QR code or type the reference" onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="btn-primary shrink-0" disabled={busy}>{busy ? 'Checking…' : 'Check in'}</button>
        </div>
      </form>

      <div className="mt-4 min-h-20" aria-live="polite">
        {outcome?.kind === 'error' && (
          <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{outcome.message}</p>
        )}
        {outcome?.kind === 'result' && <ResultPanel data={outcome.data} busy={busy} onUndo={undo} />}
      </div>

      {totals && (
        <p className="mt-2 text-sm text-slate-600 tabular-nums">{`${totals.checkedInTickets} of ${guests(totals.totalTickets)} checked in`}</p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Done</button>
      </div>
    </Modal>
  )
}

function ResultPanel({ data, busy, onUndo }: { data: CheckInResponse; busy: boolean; onUndo: (bookingId: string) => void }) {
  const { ticket } = data
  const who = `${ticket.name}, ${guests(ticket.tickets)}`
  if (data.result === 'NOT_CHECKED_IN') {
    return <p role="status" className="rounded-lg bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800">{`Check-in undone for ${ticket.name}`}</p>
  }
  if (data.result === 'ALREADY_CHECKED_IN') {
    const when = ticket.checkedInAt ? formatDateTime(ticket.checkedInAt) : 'an earlier scan'
    return (
      <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
        {`Already checked in: ${who}, at ${when}`}
      </p>
    )
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-4 py-3">
      <p role="status" className="text-sm font-medium text-emerald-900">{`Checked in: ${who}`}</p>
      <button type="button" className="btn-ghost shrink-0 px-3 text-sm" disabled={busy}
        onClick={() => onUndo(ticket.bookingId)} aria-label={`Undo check-in for ${ticket.name}`}>Undo</button>
    </div>
  )
}
