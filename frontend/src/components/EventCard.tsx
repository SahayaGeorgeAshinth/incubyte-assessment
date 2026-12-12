import type { EventItem } from '../types'
import { availability, type EventAvailability } from '../lib/events'
import { formatDateTime, formatPrice, relativeTime, titleCase } from '../lib/format'
import { Badge } from './ui'

const CATEGORY_ICON: Record<string, string> = { CONCERT: '🎵', CONFERENCE: '🎤', SPORTS: '🏟️', THEATRE: '🎭', OTHER: '✨' }

export function availabilityLabel(a: EventAvailability, seats: number) {
  switch (a) {
    case 'started': return { text: 'Already started', tone: 'slate' as const }
    case 'sold-out': return { text: 'Sold out', tone: 'rose' as const }
    case 'low': return { text: `Only ${seats} left`, tone: 'amber' as const }
    default: return { text: `${seats.toLocaleString()} seats left`, tone: 'green' as const }
  }
}

export function EventCard({ event, onBook, now }: { event: EventItem; onBook: (e: EventItem) => void; now?: number }) {
  const a = availability(event, now)
  const label = availabilityLabel(a, event.seatsAvailable)
  const bookable = a === 'available' || a === 'low'
  const rel = relativeTime(event.dateTime, now)
  const reason = a === 'started' ? 'This event has already started' : a === 'sold-out' ? 'No seats left' : undefined

  return (
    <article className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md" aria-labelledby={`ev-${event.id}`}>
      <div className="flex items-center justify-between gap-2">
        <Badge tone="indigo"><span aria-hidden className="mr-1">{CATEGORY_ICON[event.category] ?? '✨'}</span>{titleCase(event.category)}</Badge>
        <Badge tone={label.tone}>{label.text}</Badge>
      </div>
      <h3 id={`ev-${event.id}`} className="mt-3 line-clamp-2 text-lg font-semibold leading-snug break-words">{event.name}</h3>
      <dl className="mt-2 space-y-1 text-sm text-slate-600">
        <div className="flex gap-2"><dt className="sr-only">When</dt><dd>📅 {formatDateTime(event.dateTime)}{rel && a !== 'started' && <span className="text-slate-400"> · {rel}</span>}</dd></div>
        <div className="flex gap-2"><dt className="sr-only">Where</dt><dd className="break-words">📍 {event.venue}</dd></div>
        <div className="flex gap-2"><dt className="sr-only">Code</dt><dd className="font-mono text-xs text-slate-400">{event.code}</dd></div>
      </dl>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <p className="text-xl font-bold">{formatPrice(event.price)}<span className="text-xs font-normal text-slate-500">{event.price > 0 ? ' / ticket' : ''}</span></p>
        <button type="button" className="btn-primary" disabled={!bookable} title={reason} onClick={() => onBook(event)}
          aria-label={bookable ? `Book tickets for ${event.name}` : `${label.text}: ${event.name}`}>
          {a === 'sold-out' ? 'Sold out' : a === 'started' ? 'Closed' : 'Book'}
        </button>
      </div>
    </article>
  )
}
