import { describe, expect, it } from 'vitest'
import { passwordStrength, toEventInput, validateEmail, validateEventForm, validateLogin, validatePassword, validateRegister, type EventFormValues } from './validation'

describe('auth validation', () => {
  it('validates emails', () => {
    expect(validateEmail('')).toMatch(/required/)
    expect(validateEmail('nope')).toMatch(/valid/)
    expect(validateEmail('a b@c.com')).toMatch(/valid/)
    expect(validateEmail(' a@b.co ')).toBeUndefined()
    expect(validateEmail(`${'a'.repeat(250)}@b.co`)).toMatch(/valid/)
  })
  it('validates passwords with the server rules', () => {
    expect(validatePassword('')).toMatch(/required/)
    expect(validatePassword('abc12')).toMatch(/at least 8/)
    expect(validatePassword('abcdefgh')).toMatch(/letter and one number/)
    expect(validatePassword('12345678')).toMatch(/letter and one number/)
    expect(validatePassword('a1'.repeat(37))).toMatch(/at most 72/)
    // 42 characters but 82 bytes; the server's hashing only reads 72 bytes.
    expect(validatePassword('a1' + 'é'.repeat(40))).toMatch(/too long/)
    expect(validatePassword('password1')).toBeUndefined()
  })
  it('checks register fields and the confirmation', () => {
    expect(validateRegister({ name: ' ', email: 'x@y.z', password: 'password1', confirm: 'password1' })).toEqual({ name: 'Name is required.' })
    expect(validateRegister({ name: 'A', email: 'x@y.z', password: 'password1', confirm: 'password2' })).toEqual({ confirm: 'Passwords do not match.' })
    expect(validateRegister({ name: 'x'.repeat(101), email: 'x@y.z', password: 'password1', confirm: 'password1' }).name).toMatch(/100/)
    expect(validateRegister({ name: 'A', email: 'x@y.z', password: 'password1', confirm: 'password1' })).toEqual({})
  })
  it('checks login fields', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({ email: 'Email is required.', password: 'Password is required.' })
  })
  it('scores password strength', () => {
    expect(passwordStrength('')).toBe(0)
    expect(passwordStrength('password1')).toBe(1)
    expect(passwordStrength('Password1!Long')).toBe(4)
  })
})

describe('event form validation', () => {
  const now = Date.parse('2027-01-01T00:00:00')
  const ok: EventFormValues = { code: 'rock-27', name: ' Rock Night ', venue: 'Arena', category: 'CONCERT', dateTime: '2027-02-01T19:30', price: '499.50', seatsAvailable: '200' }

  it('accepts a valid form', () => {
    expect(validateEventForm(ok, { now })).toEqual({})
  })
  it('accepts codes the server accepts: 3 to 20 letters, digits or hyphens', () => {
    expect(validateEventForm({ ...ok, code: 'abc' }, { now })).toEqual({})
    expect(validateEventForm({ ...ok, code: 'A'.repeat(20) }, { now })).toEqual({})
  })
  it.each<[Partial<EventFormValues>, keyof EventFormValues, RegExp]>([
    [{ code: '' }, 'code', /required/],
    [{ code: 'has space' }, 'code', /letters, numbers/],
    [{ code: 'ab' }, 'code', /3-20/],
    [{ code: 'x'.repeat(21) }, 'code', /3-20/],
    [{ code: 'rock_27' }, 'code', /letters, numbers/],
    [{ name: '   ' }, 'name', /required/],
    [{ venue: '' }, 'venue', /required/],
    [{ category: 'PARTY' }, 'category', /Choose/],
    [{ dateTime: '' }, 'dateTime', /Choose/],
    [{ dateTime: '2026-12-31T23:59' }, 'dateTime', /future/],
    [{ price: '' }, 'price', /required/],
    [{ price: '-1' }, 'price', /like 499/],
    [{ price: '1.999' }, 'price', /like 499/],
    [{ price: 'abc' }, 'price', /like 499/],
    [{ seatsAvailable: '1.5' }, 'seatsAvailable', /whole number/],
    [{ seatsAvailable: '-3' }, 'seatsAvailable', /whole number/],
    [{ seatsAvailable: '' }, 'seatsAvailable', /required/],
  ])('rejects %j', (patch, field, msg) => {
    expect(validateEventForm({ ...ok, ...patch }, { now })[field]).toMatch(msg)
  })
  it('allows 0 price and 0 seats', () => {
    expect(validateEventForm({ ...ok, price: '0', seatsAvailable: '0' }, { now })).toEqual({})
  })
  it('skips the future check when editing without changing the date', () => {
    expect(validateEventForm({ ...ok, dateTime: '2026-12-31T23:59' }, { now, requireFuture: false })).toEqual({})
  })
  it('normalises input for the API', () => {
    const input = toEventInput(ok)
    expect(input).toMatchObject({ code: 'ROCK-27', name: 'Rock Night', venue: 'Arena', price: 499.5, seatsAvailable: 200 })
    expect(input.dateTime).toBe(new Date('2027-02-01T19:30').toISOString())
  })
})
