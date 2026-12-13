import { Prisma } from '@prisma/client';
import { bookingToIcs, escapeIcsText, foldIcsLine } from '../../src/modules/bookings/calendar';
import { BookingWithEvent } from '../../src/modules/bookings/booking.dto';

const booking = (overrides: Partial<BookingWithEvent> = {}): BookingWithEvent =>
  ({
    id: 'b1b1b1b1-0000-4000-8000-000000000001',
    userId: 'u1',
    eventId: 'e1',
    tickets: 2,
    unitPrice: new Prisma.Decimal(49.5),
    totalPrice: new Prisma.Decimal(99),
    status: 'CONFIRMED',
    bookedAt: new Date('2027-01-01T10:00:00Z'),
    cancelledAt: null,
    checkedInAt: null,
    idempotencyKey: null,
    event: {
      id: 'e1',
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      dateTime: new Date('2027-03-05T18:30:00Z'),
      price: new Prisma.Decimal(49.5),
      seatsAvailable: 10,
      createdAt: new Date('2026-12-01T00:00:00Z'),
      updatedAt: new Date('2026-12-01T00:00:00Z'),
    },
    ...overrides,
  }) as BookingWithEvent;

describe('escapeIcsText', () => {
  it('escapes backslashes, semicolons, commas and newlines as RFC 5545 requires', () => {
    expect(escapeIcsText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\;c\\,d\\ne\\nf');
  });
});

describe('foldIcsLine', () => {
  it('leaves lines of 75 characters or fewer alone', () => {
    expect(foldIcsLine('x'.repeat(75))).toBe('x'.repeat(75));
  });

  it('folds longer lines with CRLF and a leading space', () => {
    expect(foldIcsLine('x'.repeat(160))).toBe(
      `${'x'.repeat(75)}\r\n ${'x'.repeat(74)}\r\n ${'x'.repeat(11)}`,
    );
  });

  it('never splits a multi-byte character', () => {
    const folded = foldIcsLine('é'.repeat(50));
    for (const line of folded.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, '')).toBe('é'.repeat(50));
  });
});

describe('bookingToIcs', () => {
  it('builds a VCALENDAR with one event at the booked time and place', () => {
    const ics = bookingToIcs(booking(), new Date('2027-01-02T00:00:00Z'));
    const lines = ics.split('\r\n');

    expect(ics.endsWith('\r\n')).toBe(true);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toEqual(
      expect.arrayContaining([
        'VERSION:2.0',
        'PRODID:-//TicketHive//Event Ticket Booking//EN',
        'BEGIN:VEVENT',
        'UID:b1b1b1b1-0000-4000-8000-000000000001@tickethive',
        'DTSTAMP:20270102T000000Z',
        'DTSTART:20270305T183000Z',
        'DURATION:PT2H',
        'SUMMARY:Rock Night',
        'LOCATION:City Arena',
        'DESCRIPTION:2 tickets for ROCK-2027\\, total 99.00',
        'STATUS:CONFIRMED',
        'END:VEVENT',
        'END:VCALENDAR',
      ]),
    );
  });

  it('marks a cancelled booking as cancelled', () => {
    const ics = bookingToIcs(booking({ status: 'CANCELLED' }));

    expect(ics).toContain('\r\nSTATUS:CANCELLED\r\n');
  });

  it('escapes user-entered text so it cannot inject calendar properties', () => {
    const b = booking();
    b.event.name = 'Show\r\nATTENDEE:mailto:evil@example.com';

    const ics = bookingToIcs(b);

    expect(ics).toContain('SUMMARY:Show\\nATTENDEE:mailto:evil@example.com');
    expect(ics.split('\r\n').some((line) => line.startsWith('ATTENDEE'))).toBe(false);
  });

  it('says "1 ticket" in the singular', () => {
    expect(bookingToIcs(booking({ tickets: 1 }))).toContain('DESCRIPTION:1 ticket for ROCK-2027');
  });
});
