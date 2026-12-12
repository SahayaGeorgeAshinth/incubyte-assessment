const CURRENCY = (import.meta.env.VITE_CURRENCY as string | undefined) || 'INR'
const LOCALE = (import.meta.env.VITE_LOCALE as string | undefined) || 'en-IN'

const money = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 2 })
const dateTime = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' })

export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return value === 0 ? 'Free' : money.format(value)
}

export function formatMoney(value: number): string {
  return Number.isFinite(value) ? money.format(value) : '—'
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? 'Date to be announced' : dateTime.format(d)
}

export function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

/** Converts an ISO string to the value a <input type="datetime-local"> expects, in local time. */
export function toLocalInputValue(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Converts a datetime-local value (local time) to an ISO string, or null if invalid. */
export function fromLocalInputValue(value: string): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Human "in 3 days" style label; returns null for invalid dates. */
export function relativeTime(iso: string, now: number = Date.now()): string | null {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const diff = t - now
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  const abs = Math.abs(diff)
  const minute = 60_000, hour = 60 * minute, day = 24 * hour
  if (abs < hour) return rtf.format(Math.round(diff / minute), 'minute')
  if (abs < day) return rtf.format(Math.round(diff / hour), 'hour')
  return rtf.format(Math.round(diff / day), 'day')
}

const weekdayTime = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const yearOnly = new Intl.DateTimeFormat(LOCALE, { year: 'numeric' })

/** "Sat, 7:30 pm" (adds the year when it is not the current one); pairs with a date block. */
export function formatTime(iso: string, now: number = Date.now()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Time to be announced'
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return sameYear ? weekdayTime.format(d) : `${weekdayTime.format(d)} · ${yearOnly.format(d)}`
}

/** A 0..1 rate as a percentage with one decimal, e.g. 0.5333 -> "53.3%". */
export function formatPercent(rate: number): string {
  return Number.isFinite(rate) ? `${(Math.round(rate * 1000) / 10).toFixed(1)}%` : '—'
}
