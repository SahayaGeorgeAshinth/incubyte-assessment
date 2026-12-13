import { CATEGORIES, type EventInput } from '../types'
import { fromLocalInputValue } from './format'

export type Errors<K extends string> = Partial<Record<K, string>>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string | undefined {
  const v = email.trim()
  if (!v) return 'Email is required.'
  if (v.length > 254 || !EMAIL_RE.test(v)) return 'Enter a valid email address.'
}

export function validatePassword(pw: string): string | undefined {
  if (!pw) return 'Password is required.'
  if (pw.length < 8) return 'Use at least 8 characters.'
  if (pw.length > 72) return 'Use at most 72 characters.'
  if (new TextEncoder().encode(pw).length > 72) return 'This password is too long: accented letters and emoji count as more than one character.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Include at least one letter and one number.'
}

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++
  return score as 0 | 1 | 2 | 3 | 4
}

export function validateRegister(v: { name: string; email: string; password: string; confirm: string }) {
  const e: Errors<'name' | 'email' | 'password' | 'confirm'> = {}
  const name = v.name.trim()
  if (!name) e.name = 'Name is required.'
  else if (name.length > 100) e.name = 'Name must be 100 characters or fewer.'
  e.email = validateEmail(v.email)
  e.password = validatePassword(v.password)
  if (!e.password && v.confirm !== v.password) e.confirm = 'Passwords do not match.'
  return clean(e)
}

export function validateLogin(v: { email: string; password: string }) {
  const e: Errors<'email' | 'password'> = {}
  e.email = validateEmail(v.email)
  if (!v.password) e.password = 'Password is required.'
  return clean(e)
}

/** New password + confirmation, as on the reset-password page. */
export function validateNewPassword(v: { password: string; confirm: string }) {
  const e: Errors<'password' | 'confirm'> = {}
  e.password = validatePassword(v.password)
  if (!e.password && v.confirm !== v.password) e.confirm = 'Passwords do not match.'
  return clean(e)
}

export function validateChangePassword(v: { current: string; password: string; confirm: string }) {
  const e: Errors<'current' | 'password' | 'confirm'> = {}
  if (!v.current) e.current = 'Current password is required.'
  e.password = validatePassword(v.password)
  if (!e.password && v.current && v.password === v.current) e.password = 'Choose a password different from the current one.'
  if (!e.password && v.confirm !== v.password) e.confirm = 'Passwords do not match.'
  return clean(e)
}

export interface EventFormValues {
  code: string
  name: string
  venue: string
  category: string
  dateTime: string // datetime-local value
  price: string
  seatsAvailable: string
}

export type EventFormErrors = Errors<keyof EventFormValues>

export function validateEventForm(v: EventFormValues, opts: { now?: number; requireFuture?: boolean } = {}) {
  const { now = Date.now(), requireFuture = true } = opts
  const e: EventFormErrors = {}
  const code = v.code.trim()
  if (!code) e.code = 'Event code is required.'
  else if (!/^[A-Za-z0-9-]+$/.test(code)) e.code = 'Use letters, numbers or dashes only.'
  else if (code.length < 3 || code.length > 20) e.code = 'Use 3-20 characters.'
  if (!v.name.trim()) e.name = 'Name is required.'
  else if (v.name.trim().length > 200) e.name = 'Name must be 200 characters or fewer.'
  if (!v.venue.trim()) e.venue = 'Venue is required.'
  else if (v.venue.trim().length > 200) e.venue = 'Venue must be 200 characters or fewer.'
  if (!(CATEGORIES as readonly string[]).includes(v.category)) e.category = 'Choose a category.'
  const iso = fromLocalInputValue(v.dateTime)
  if (!iso) e.dateTime = 'Choose a date and time.'
  else if (requireFuture && new Date(iso).getTime() <= now) e.dateTime = 'The event must be in the future.'
  const price = v.price.trim()
  if (price === '') e.price = 'Price is required.'
  else if (!/^\d+(\.\d{1,2})?$/.test(price)) e.price = 'Enter a price like 499 or 499.50.'
  else if (Number(price) > 1_000_000) e.price = 'Price looks too high.'
  const seats = v.seatsAvailable.trim()
  if (seats === '') e.seatsAvailable = 'Seats are required.'
  else if (!/^\d+$/.test(seats)) e.seatsAvailable = 'Seats must be a whole number of 0 or more.'
  else if (Number(seats) > 1_000_000) e.seatsAvailable = 'Seats look too high.'
  return clean(e)
}

export function toEventInput(v: EventFormValues): EventInput {
  return {
    code: v.code.trim().toUpperCase(),
    name: v.name.trim(),
    venue: v.venue.trim(),
    category: v.category as EventInput['category'],
    dateTime: fromLocalInputValue(v.dateTime) ?? '',
    price: Number(v.price),
    seatsAvailable: Number(v.seatsAvailable),
  }
}

function clean<T extends Record<string, string | undefined>>(e: T): Partial<Record<keyof T, string>> {
  const out: Partial<Record<keyof T, string>> = {}
  for (const k of Object.keys(e) as (keyof T)[]) if (e[k]) out[k] = e[k]
  return out
}
