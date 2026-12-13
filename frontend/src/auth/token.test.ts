import { describe, expect, it } from 'vitest'
import { isExpired, loadSession, saveSession, SESSION_KEY, tokenExpiry } from './token'
import { safeRedirect } from './redirect'
import { makeToken, user } from '../test/utils'

describe('session storage', () => {
  it('reads the exp claim', () => {
    const t = makeToken(60_000)
    expect(tokenExpiry(t)).toBeGreaterThan(Date.now())
    expect(tokenExpiry('not-a-jwt')).toBeNull()
    expect(tokenExpiry('a.!!!.c')).toBeNull()
  })
  it('detects expiry', () => {
    expect(isExpired(makeToken(-1000))).toBe(true)
    expect(isExpired(makeToken(60_000))).toBe(false)
    expect(isExpired('opaque')).toBe(false)
  })
  it('drops expired, corrupt or malformed sessions', () => {
    saveSession({ token: makeToken(-1000), user })
    expect(loadSession()).toBeNull()
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    localStorage.setItem(SESSION_KEY, '{broken')
    expect(loadSession()).toBeNull()
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 1 }))
    expect(loadSession()).toBeNull()
  })
  it('keeps a valid session', () => {
    const t = makeToken()
    saveSession({ token: t, user })
    expect(loadSession()).toEqual({ token: t, user })
  })
})

describe('safeRedirect', () => {
  it.each([
    [undefined, '/'],
    ['https://evil.com', '/'],
    ['//evil.com', '/'],
    ['/\\evil.com', '/'],
    ['/login', '/'],
    ['/bookings', '/bookings'],
    ['/?name=rock', '/?name=rock'],
  ])('%j -> %j', (from, to) => {
    expect(safeRedirect(from)).toBe(to)
  })
})
