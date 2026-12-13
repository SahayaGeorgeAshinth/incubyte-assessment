import type { EventItem } from '../types'
import { availability, type EventAvailability } from '../lib/events'
import { formatDateTime, formatPrice, formatTime, relativeTime, titleCase } from '../lib/format'
import { IconCalendar, IconPin } from './icons'
import type { Tone } from './ui'

// eslint-disable-next-line react-refresh/only-export-components
export function availabilityLabel(a: EventAvailability, seats: number): { text: string; tone: Tone } {
  switch (a) {
    case 'cancelled': return { text: 'Cancelled by the organiser', tone: 'rose' }
    case 'started': return { text: 'Already started', tone: 'slate' }
    case 'sold-out': return { text: 'Sold out', tone: 'rose' }
    case 'low': return { text: `Only ${seats} left`, tone: 'amber' }
    default: return { text: `${seats.toLocaleString()} seats left`, tone: 'green' }
  }
}

const TONE_TEXT: Record<Tone, string> = {
  slate: 'text-slate-500', green: 'text-emerald-700', amber: 'text-amber-700', rose: 'text-rose-700', indigo: 'text-indigo-700',
}
const TONE_DOT: Record<Tone, string> = {
  slate: 'bg-slate-400', green: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500', indigo: 'bg-indigo-500',
}

export function DateBlock({ iso, muted = false }: { iso: string; muted?: boolean }) {
  const d = new Date(iso)
  const valid = !Number.isNaN(d.getTime())
  return (
    <div className={`flex w-14 shrink-0 flex-col items-center self-start rounded-lg border py-2 ${muted ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-indigo-100 bg-indigo-50 text-indigo-700'}`} aria-hidden>
      <span className="text-[11px] font-semibold tracking-wider uppercase">{valid ? d.toLocaleString('en', { month: 'short' }) : 'TBA'}</span>
      <span className="text-xl leading-tight font-semibold tabular-nums">{valid ? d.getDate() : '–'}</span>
    </div>
  )
}

/** Waitlist controls for a sold-out event; position is set when you already hold a place. */
export interface WaitlistControls {
  position?: number
  busy?: boolean
  onJoin: (e: EventItem) => void
  onLeave: (e: EventItem) => void
}

export function EventCard({ event, onBook, now, waitlist }: { event: EventItem; onBook: (e: EventItem) => void; now?: number; waitlist?: WaitlistControls }) {
  const a = availability(event, now)
  const label = availabilityLabel(a, event.seatsAvailable)
  const bookable = a === 'available' || a === 'low'
  const rel = relativeTime(event.dateTime, now)
  const reason = a === 'cancelled' ? 'The organiser cancelled this event' : a === 'started' ? 'This event has already started' : a === 'sold-out' ? 'No seats left' : undefined
  const waiting = a === 'sold-out' && waitlist?.position !== undefined

  return (
    <article className="card flex flex-col p-5 transition-shadow duration-200 hover:shadow-lg hover:shadow-slate-200/60" aria-labelledby={`ev-${event.id}`}>
      <div className="flex gap-4">
        <DateBlock iso={event.dateTime} muted={!bookable} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{titleCase(event.category)}</p>
          <h3 id={`ev-${event.id}`} className="mt-1 line-clamp-2 text-base leading-snug font-semibold break-words text-slate-900">{event.name}</h3>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <dt className="sr-only">When</dt>
          <IconCalendar size={16} className="shrink-0 text-slate-400" />
          <dd className="truncate" title={formatDateTime(event.dateTime)}>
            {formatTime(event.dateTime)}{rel && a !== 'started' && <span className="text-slate-500"> · {rel}</span>}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Where</dt>
          <IconPin size={16} className="shrink-0 text-slate-400" />
          <dd className="truncate" title={event.venue}>{event.venue}</dd>
        </div>
      </dl>
      <div className="mt-auto pt-5">
        <div className="flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-lg font-semibold text-slate-900 tabular-nums">
              {formatPrice(event.price)}
              {event.price > 0 && <span className="text-xs font-normal text-slate-500"> / ticket</span>}
            </p>
            <p className={`mt-0.5 flex items-center gap-1.5 text-xs font-medium ${TONE_TEXT[label.tone]}`}>
              <span className={`size-1.5 rounded-full ${TONE_DOT[label.tone]}`} aria-hidden />{label.text}
            </p>
            {waiting && <p className="mt-0.5 text-xs font-medium text-indigo-700">#{waitlist!.position} on the waitlist</p>}
          </div>
          {a === 'sold-out' && waitlist ? (
            waiting ? (
              <button type="button" className="btn-secondary" disabled={waitlist.busy} onClick={() => waitlist.onLeave(event)}
                aria-label={`Leave the waitlist for ${event.name}`}>Leave</button>
            ) : (
              <button type="button" className="btn-secondary" disabled={waitlist.busy} onClick={() => waitlist.onJoin(event)}
                title="Hold your place in line in case seats free up" aria-label={`Join the waitlist for ${event.name}`}>Join waitlist</button>
            )
          ) : (
            <button type="button" className="btn-primary" disabled={!bookable} title={reason} onClick={() => onBook(event)}
              aria-label={bookable ? `Book tickets for ${event.name}` : `${label.text}: ${event.name}`}>
              {a === 'sold-out' ? 'Sold out' : a === 'started' ? 'Closed' : a === 'cancelled' ? 'Cancelled' : 'Book'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
