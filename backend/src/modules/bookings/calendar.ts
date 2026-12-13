import { BookingWithEvent } from './booking.dto';

/**
 * Builds iCalendar (RFC 5545) files so a booking can be added to any calendar app.
 * Events have no end time in this system, so each calendar entry lasts two hours.
 */
const EVENT_DURATION = 'PT2H';
const MAX_LINE_OCTETS = 75;

/** Escapes text values; newlines become "\n" so input can never start a new property. */
export const escapeIcsText = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/** Folds a content line at 75 octets with CRLF + space, without splitting a UTF-8 character. */
export function foldIcsLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let limit = MAX_LINE_OCTETS;
  for (const char of line) {
    if (Buffer.byteLength(current + char, 'utf8') > limit) {
      parts.push(current);
      current = '';
      limit = MAX_LINE_OCTETS - 1; // continuation lines start with a space
    }
    current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** 2027-03-05T18:30:00.000Z -> 20270305T183000Z */
const icsDate = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

export function bookingToIcs(booking: BookingWithEvent, now: Date = new Date()): string {
  const { event } = booking;
  const ticketWord = booking.tickets === 1 ? 'ticket' : 'tickets';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TicketHive//Event Ticket Booking//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@tickethive`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(event.dateTime)}`,
    `DURATION:${EVENT_DURATION}`,
    `SUMMARY:${escapeIcsText(event.name)}`,
    `LOCATION:${escapeIcsText(event.venue)}`,
    `DESCRIPTION:${escapeIcsText(
      `${booking.tickets} ${ticketWord} for ${event.code}, total ${booking.totalPrice.toFixed(2)}`,
    )}`,
    `STATUS:${booking.status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
