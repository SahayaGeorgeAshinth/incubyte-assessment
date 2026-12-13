import { describe, expect, it } from 'vitest'
import { ticketLink, ticketQrDataUrl } from './ticket'
import { canCancel } from './events'
import { makeBooking } from '../test/utils'

describe('ticket codes', () => {
  it('is a link to the door page, so a phone camera can open it', () => {
    const b = makeBooking({ id: '3f2b0c4e-1111-4000-8000-000000000000' })
    expect(ticketLink(b, 'https://tickethive.example.com')).toBe(
      'https://tickethive.example.com/check-in/3f2b0c4e-1111-4000-8000-000000000000',
    )
  })

  it('points at the address the app is running on by default', () => {
    const b = makeBooking({ id: '3f2b0c4e-1111-4000-8000-000000000000' })
    expect(ticketLink(b)).toBe(`${window.location.origin}/check-in/3f2b0c4e-1111-4000-8000-000000000000`)
  })

  it('renders the code as an SVG image that needs no canvas or network', async () => {
    const url = await ticketQrDataUrl('TICKETHIVE:3f2b0c4e-1111-4000-8000-000000000000')
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1))
    expect(svg).toMatch(/^<svg[\s\S]*<\/svg>\s*$/)
    expect(svg).toContain('<path')
  })

  it('gives different codes different images', async () => {
    const a = await ticketQrDataUrl('TICKETHIVE:3f2b0c4e-1111-4000-8000-000000000000')
    const b = await ticketQrDataUrl('TICKETHIVE:3f2b0c4e-1111-4000-8000-000000000001')
    expect(a).not.toBe(b)
  })
})

describe('cancelling a checked-in booking', () => {
  it('is not allowed once the guest has been checked in', () => {
    expect(canCancel(makeBooking({ checkedInAt: new Date().toISOString() }))).toBe(false)
    expect(canCancel(makeBooking({ checkedInAt: null }))).toBe(true)
  })
})
