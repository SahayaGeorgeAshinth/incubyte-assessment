import { PrismaClient } from '@prisma/client';
import { NotFoundError } from '../../errors/HttpError';
import { toCsv } from '../../utils/csv';

export interface Attendee {
  bookingId: string;
  name: string;
  email: string;
  tickets: number;
  bookedAt: string;
  checkedInAt: string | null;
}

export interface AttendeeList {
  event: { id: string; code: string; name: string; dateTime: string };
  totalTickets: number;
  /** Tickets on bookings that have been checked in at the door. */
  checkedInTickets: number;
  attendees: Attendee[];
}

/** The door list for one event: who holds confirmed tickets, in booking order. */
export class AttendeesService {
  constructor(private readonly db: PrismaClient) {}

  async forEvent(eventId: string): Promise<AttendeeList> {
    const event = await this.db.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundError('Event not found');
    const bookings = await this.db.booking.findMany({
      where: { eventId, status: 'CONFIRMED' },
      include: { user: { select: { name: true, email: true } } },
      orderBy: [{ bookedAt: 'asc' }, { id: 'asc' }],
    });
    return {
      event: { id: event.id, code: event.code, name: event.name, dateTime: event.dateTime.toISOString() },
      totalTickets: bookings.reduce((sum, b) => sum + b.tickets, 0),
      checkedInTickets: bookings.reduce((sum, b) => sum + (b.checkedInAt ? b.tickets : 0), 0),
      attendees: bookings.map((b) => ({
        bookingId: b.id,
        name: b.user.name,
        email: b.user.email,
        tickets: b.tickets,
        bookedAt: b.bookedAt.toISOString(),
        checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
      })),
    };
  }
}

export const attendeesToCsv = (list: AttendeeList): string =>
  toCsv(
    ['Booking ID', 'Name', 'Email', 'Tickets', 'Booked at', 'Checked in at'],
    list.attendees.map((a) => [a.bookingId, a.name, a.email, a.tickets, a.bookedAt, a.checkedInAt ?? '']),
  );
