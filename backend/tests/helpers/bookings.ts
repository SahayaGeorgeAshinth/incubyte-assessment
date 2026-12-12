import { testDb } from './db';

/** Inserts a confirmed booking directly, e.g. for an event that has since started. */
export function insertBooking(data: {
  userId: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  status?: 'CONFIRMED' | 'CANCELLED';
}) {
  return testDb.booking.create({
    data: {
      userId: data.userId,
      eventId: data.eventId,
      tickets: data.tickets,
      unitPrice: data.unitPrice,
      totalPrice: data.unitPrice * data.tickets,
      status: data.status ?? 'CONFIRMED',
    },
  });
}
