import { Prisma, PrismaClient } from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/HttpError';
import { BookingWithEvent } from './booking.dto';

type Tx = Prisma.TransactionClient;

/**
 * Booking rules. Seat changes use conditional, single-statement updates inside a
 * transaction, so two requests can never both take the last seat and a booking
 * can never be cancelled (and its seats returned) twice.
 */
export class BookingService {
  constructor(private readonly db: PrismaClient) {}

  book(userId: string, eventId: string, tickets: number): Promise<BookingWithEvent> {
    return this.db.$transaction(async (tx) => {
      const now = new Date();
      const reserved = await tx.event.updateMany({
        where: { id: eventId, dateTime: { gt: now }, seatsAvailable: { gte: tickets } },
        data: { seatsAvailable: { decrement: tickets } },
      });
      if (reserved.count === 0) {
        throw await this.explainBookingFailure(tx, eventId, tickets, now);
      }

      // The row is now locked by our update, so the price read here is the one we charge.
      const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
      return tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          unitPrice: event.price,
          totalPrice: event.price.mul(tickets),
        },
        include: { event: true },
      });
    });
  }

  listForUser(userId: string): Promise<BookingWithEvent[]> {
    return this.db.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
  }

  cancel(userId: string, bookingId: string): Promise<BookingWithEvent> {
    return this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { event: true } });
      if (!booking) throw new NotFoundError('Booking not found');
      if (booking.userId !== userId) throw new ForbiddenError('You can only cancel your own bookings');
      if (booking.status === 'CANCELLED') throw new ConflictError('Booking is already cancelled');
      if (booking.event.dateTime <= new Date()) {
        throw new ConflictError('Cannot cancel a booking after the event has started');
      }

      // Conditional on CONFIRMED: of several concurrent cancels, exactly one wins.
      const cancelled = await tx.booking.updateMany({
        where: { id: bookingId, status: 'CONFIRMED' },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      if (cancelled.count === 0) throw new ConflictError('Booking is already cancelled');

      await tx.event.update({
        where: { id: booking.eventId },
        data: { seatsAvailable: { increment: booking.tickets } },
      });
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { event: true } });
    });
  }

  /** Works out which rule a failed conditional update broke, for a precise error message. */
  private async explainBookingFailure(tx: Tx, eventId: string, tickets: number, now: Date): Promise<Error> {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) return new NotFoundError('Event not found');
    if (event.dateTime <= now) return new ConflictError('Event has already started');
    if (event.seatsAvailable === 0) return new ConflictError('Event is sold out');
    return new ConflictError(
      `Only ${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'} available`,
    );
  }
}
