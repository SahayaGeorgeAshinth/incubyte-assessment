import { describe, expect, it } from 'vitest'
import { formatDateTime, formatMoney, formatPrice, fromLocalInputValue, relativeTime, titleCase, toLocalInputValue, formatPercent } from './format'

describe('format helpers', () => {
  it('formats prices and free events', () => {
    expect(formatPrice(0)).toBe('Free')
    expect(formatPrice(499.5)).toContain('499.5')
    expect(formatPrice(Number.NaN)).toBe('—')
    expect(formatMoney(0)).not.toBe('Free')
  })
  it('handles invalid dates', () => {
    expect(formatDateTime('nope')).toBe('Date to be announced')
    expect(toLocalInputValue('nope')).toBe('')
    expect(fromLocalInputValue('')).toBeNull()
    expect(fromLocalInputValue('garbage')).toBeNull()
    expect(relativeTime('nope')).toBeNull()
  })
  it('round-trips datetime-local values', () => {
    const iso = new Date('2027-05-06T07:08').toISOString()
    expect(toLocalInputValue(iso)).toBe('2027-05-06T07:08')
    expect(fromLocalInputValue('2027-05-06T07:08')).toBe(iso)
  })
  it('describes relative times', () => {
    const now = Date.parse('2027-01-01T00:00:00Z')
    expect(relativeTime(new Date(now + 3 * 86_400_000).toISOString(), now)).toBe('in 3 days')
    expect(relativeTime(new Date(now + 2 * 3_600_000).toISOString(), now)).toBe('in 2 hours')
    expect(relativeTime(new Date(now + 5 * 60_000).toISOString(), now)).toBe('in 5 minutes')
  })
  it('title-cases categories', () => {
    expect(titleCase('CONCERT')).toBe('Concert')
  })
})

describe('formatPercent', () => {
  it('formats a 0..1 rate with one decimal place', () => {
    expect(formatPercent(0.5333)).toBe('53.3%')
    expect(formatPercent(0)).toBe('0.0%')
    expect(formatPercent(1)).toBe('100.0%')
  })

  it('shows a dash for non-finite values', () => {
    expect(formatPercent(Number.NaN)).toBe('—')
  })
})
