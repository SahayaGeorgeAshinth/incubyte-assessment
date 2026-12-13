import { useEffect, useState, type FormEvent } from 'react'
import { eventsApi } from '../api'
import { ApiError, errorMessage, fieldErrors } from '../api/client'
import { CATEGORIES, type EventInput, type EventItem } from '../types'
import { toLocalInputValue, titleCase } from '../lib/format'
import { toEventInput, validateEventForm, type EventFormErrors, type EventFormValues } from '../lib/validation'
import { Modal } from './Modal'
import { errProps, Field } from './ui'

const EMPTY: EventFormValues = { code: '', name: '', venue: '', category: 'CONCERT', dateTime: '', price: '', seatsAvailable: '' }

function toForm(e: EventItem): EventFormValues {
  return {
    code: e.code, name: e.name, venue: e.venue, category: e.category,
    dateTime: toLocalInputValue(e.dateTime), price: String(e.price), seatsAvailable: String(e.seatsAvailable),
  }
}

/** Only the fields the admin actually changed, so an untouched past date is not re-validated. */
export function changedFields(original: EventItem, next: EventInput): Partial<EventInput> {
  const out: Partial<EventInput> = {}
  if (next.code !== original.code) out.code = next.code
  if (next.name !== original.name) out.name = next.name
  if (next.venue !== original.venue) out.venue = next.venue
  if (next.category !== original.category) out.category = next.category
  if (toLocalInputValue(next.dateTime) !== toLocalInputValue(original.dateTime)) out.dateTime = next.dateTime
  if (next.price !== original.price) out.price = next.price
  if (next.seatsAvailable !== original.seatsAvailable) out.seatsAvailable = next.seatsAvailable
  return out
}

interface Props {
  open: boolean
  event: EventItem | null // null = create
  onClose: () => void
  onSaved: (e: EventItem, created: boolean) => void
}

export function EventFormModal({ open, event, onClose, onSaved }: Props) {
  const [v, setV] = useState<EventFormValues>(EMPTY)
  const [errors, setErrors] = useState<EventFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setV(event ? toForm(event) : EMPTY)
    setErrors({})
    setFormError(null)
  }, [open, event])

  const set = (k: keyof EventFormValues) => (val: string) => {
    setV((s) => ({ ...s, [k]: val }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const dateChanged = !event || v.dateTime !== toLocalInputValue(event.dateTime)
    const errs = validateEventForm(v, { requireFuture: dateChanged })
    setErrors(errs)
    setFormError(null)
    if (Object.keys(errs).length) return
    const input = toEventInput(v)
    setBusy(true)
    try {
      if (event) {
        const diff = changedFields(event, input)
        if (Object.keys(diff).length === 0) {
          onClose()
          return
        }
        onSaved(await eventsApi.update(event.id, diff), false)
      } else {
        onSaved(await eventsApi.create(input), true)
      }
    } catch (err) {
      const fe = fieldErrors(err) as EventFormErrors
      if (err instanceof ApiError && err.status === 409 && /code/i.test(err.message)) fe.code = err.message
      setErrors(fe)
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} title={event ? `Edit ${event.name}` : 'Create event'} onClose={onClose} busy={busy} size="lg">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field id="ev-code" label="Event code" error={errors.code} hint="Unique, 3-20 letters, digits or dashes, e.g. ROCK-2027.">
          <input {...errProps('ev-code', errors.code)} className="input font-mono uppercase" value={v.code} maxLength={20} onChange={(e) => set('code')(e.target.value)} disabled={busy} />
        </Field>
        <Field id="ev-category" label="Category" error={errors.category}>
          <select {...errProps('ev-category', errors.category)} className="input" value={v.category} onChange={(e) => set('category')(e.target.value)} disabled={busy}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field id="ev-name" label="Name" error={errors.name}>
            <input {...errProps('ev-name', errors.name)} className="input" value={v.name} maxLength={200} onChange={(e) => set('name')(e.target.value)} disabled={busy} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field id="ev-venue" label="Venue" error={errors.venue}>
            <input {...errProps('ev-venue', errors.venue)} className="input" value={v.venue} maxLength={200} onChange={(e) => set('venue')(e.target.value)} disabled={busy} />
          </Field>
        </div>
        <Field id="ev-date" label="Date and time" error={errors.dateTime}>
          <input {...errProps('ev-date', errors.dateTime)} type="datetime-local" className="input" value={v.dateTime} onChange={(e) => set('dateTime')(e.target.value)} disabled={busy} />
        </Field>
        <Field id="ev-price" label="Ticket price" error={errors.price} hint="0 for a free event.">
          <input {...errProps('ev-price', errors.price)} inputMode="decimal" className="input" value={v.price} onChange={(e) => set('price')(e.target.value)} disabled={busy} />
        </Field>
        <Field id="ev-seats" label="Seats available" error={errors.seatsAvailable}>
          <input {...errProps('ev-seats', errors.seatsAvailable)} inputMode="numeric" className="input" value={v.seatsAvailable} onChange={(e) => set('seatsAvailable')(e.target.value)} disabled={busy} />
        </Field>
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200 ring-inset sm:col-span-2">{formError}</p>}
        <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : event ? 'Save changes' : 'Create event'}</button>
        </div>
      </form>
    </Modal>
  )
}

export function AddSeatsModal({ event, onClose, onSaved }: { event: EventItem | null; onClose: () => void; onSaved: (e: EventItem) => void }) {
  const [seats, setSeats] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setSeats(''); setError(null) }, [event?.id])
  if (!event) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const s = seats.trim()
    if (!/^\d+$/.test(s) || Number(s) < 1) return setError('Enter a whole number of at least 1.')
    if (Number(s) > 100_000) return setError('You can add up to 100,000 seats at a time.')
    setBusy(true)
    setError(null)
    try {
      onSaved(await eventsApi.addSeats(event.id, Number(s)))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title={`Add seats: ${event.name}`} onClose={onClose} busy={busy} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">Currently {event.seatsAvailable.toLocaleString()} seats available.</p>
        <Field id="add-seats" label="Seats to add" error={error ?? undefined}>
          <input {...errProps('add-seats', error ?? undefined)} inputMode="numeric" className="input" value={seats} onChange={(e) => { setSeats(e.target.value); setError(null) }} disabled={busy} />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Adding…' : 'Add seats'}</button>
        </div>
      </form>
    </Modal>
  )
}
