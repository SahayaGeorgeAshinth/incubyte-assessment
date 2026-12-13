import QRCode from 'qrcode'
import type { Booking } from '../types'

/**
 * What a ticket's QR code holds: a link to the door page for this booking. A phone camera
 * opens it, and a USB scanner types it into the check-in box, which reads the same link.
 */
export const ticketLink = (booking: Pick<Booking, 'id'>, origin: string = window.location.origin): string =>
  `${origin}/check-in/${encodeURIComponent(booking.id)}`

/**
 * The QR code as an SVG data URL: it renders in an <img>, needs no canvas,
 * and never sends the code anywhere. Medium error correction survives a scuffed screen.
 */
export async function ticketQrDataUrl(code: string): Promise<string> {
  const svg = await QRCode.toString(code, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 })
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
