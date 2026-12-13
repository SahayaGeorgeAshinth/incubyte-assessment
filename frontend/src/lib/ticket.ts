import QRCode from 'qrcode'
import type { Booking } from '../types'

/** What a ticket's QR code holds; the door check-in reads exactly this. */
export const TICKET_CODE_PREFIX = 'TICKETHIVE:'

export const ticketCode = (booking: Pick<Booking, 'id'>): string => `${TICKET_CODE_PREFIX}${booking.id}`

/**
 * The QR code as an SVG data URL: it renders in an <img>, needs no canvas,
 * and never sends the code anywhere. Medium error correction survives a scuffed screen.
 */
export async function ticketQrDataUrl(code: string): Promise<string> {
  const svg = await QRCode.toString(code, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 })
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
