import { Prisma, PrismaClient } from '@prisma/client';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableEntityError,
} from '../../errors/HttpError';
import { BookingWithEvent } from './booking.dto';
import { MAX_TICKETS_PER_USER_PER_EVENT } from './booking.schemas';
import { WaitlistService } from '../waitlist/waitlist.service';
import { discountFor, PromoCodeService } from '../promo/promo.service';

type Tx = Prisma.TransactionClient;

const CHECKED_IN_CANNOT_CANCEL = 'Cannot cancel a booking that has been checked in';

/** The outcome of a booking request; `replayed` is true when an idempotency key matched an earlier booking. */
export interface BookingResult {
  booking: BookingWithEvent;
  replayed: boolean;
}

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/**
 * Booking rules. Seat changes use conditional, single-statement updates inside a
 * transaction, so two requests can never both take the last seat and a booking
 * can never be cancelled (and its seats returned) twice.
 */
export class BookingService {
  constructor(
    private readonly db: PrismaClient,
    private readonly waitlist?: WaitlistService,
    private readonly promos: PromoCodeService = new PromoCodeService(db),
  ) {}

  /**
   * Books tickets. With an idempotency key, a repeat of the same request returns the
   * original booking instead of booking again; the per-user unique index on the key
   * settles races between identical requests (the loser's transaction rolls back).
   */
  async book(
    userId: string,
    eventId: string,
    tickets: number,
    idempotencyKey?: string,
    promoCode?: string,
  ): Promise<BookingResult> {
    if (idempotencyKey) {
      const earlier = await this.findByIdempotencyKey(userId, idempotencyKey);
      if (earlier) return this.replay(earlier, eventId, tickets, promoCode);
    }
    try {
      return {
        booking: await this.reserveAndCreate(userId, eventId, tickets, idempotencyKey, promoCode),
        replayed: false,
      };
    } catch (err) {
      if (!idempotencyKey || !isUniqueViolation(err)) throw err;
      const winner = await this.findByIdempotencyKey(userId, idempotencyKey);
      if (!winner) throw err;
      return this.replay(winner, eventId, tickets, promoCode);
    }
  }

  private reserveAndCreate(
    userId: string,
    eventId: string,
    tickets: number,
    idempotencyKey?: string,
    promoCode?: string,
  ): Promise<BookingWithEvent> {
    return this.db.$transaction(async (tx) => {
      const now = new Date();
      const reserved = await tx.event.updateMany({
        where: { id: eventId, cancelledAt: null, dateTime: { gt: now }, seatsAvailable: { gte: tickets } },
        data: { seatsAvailable: { decrement: tickets } },
      });
      if (reserved.count === 0) {
        throw await this.explainBookingFailure(tx, eventId, tickets, now);
      }

      // The event row is now locked by our update, so parallel bookings for this event wait
      // here: the tickets counted below are final, and the price read is the one we charge.
      await this.assertWithinPersonalLimit(tx, userId, eventId, tickets);
      const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
      // Throwing here (a bad or used-up code) rolls back the seats reserved above.
      const promo = promoCode ? await this.promos.claim(tx, promoCode, eventId, now) : null;
      const discount = promo ? discountFor(event.price, tickets, promo.percentOff) : new Prisma.Decimal(0);
      await tx.waitlistEntry.deleteMany({ where: { userId, eventId } });
      return tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          unitPrice: event.price,
          totalPrice: event.price.mul(tickets).sub(discount),
          discount,
          promoCode: promo?.code ?? null,
          idempotencyKey,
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

  /** A single booking of the caller's; 404 if it does not exist, 403 if it is someone else's. */
  async getOwned(userId: string, bookingId: string): Promise<BookingWithEvent> {
    const booking = await this.db.booking.findUnique({ where: { id: bookingId }, include: { event: true } });
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.userId !== userId) throw new ForbiddenError('You can only view your own bookings');
    return booking;
  }

  async cancel(userId: string, bookingId: string): Promise<BookingWithEvent> {
    const cancelled = await this.cancelAndReturnSeats(userId, bookingId);
    await this.waitlist?.seatsFreed(cancelled.eventId);
    return cancelled;
  }

  private cancelAndReturnSeats(userId: string, bookingId: string): Promise<BookingWithEvent> {
    return this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { event: true } });
      if (!booking) throw new NotFoundError('Booking not found');
      if (booking.userId !== userId) throw new ForbiddenError('You can only cancel your own bookings');
      if (booking.status === 'CANCELLED') throw new ConflictError('Booking is already cancelled');
      if (booking.checkedInAt) throw new ConflictError(CHECKED_IN_CANNOT_CANCEL);
      if (booking.event.dateTime <= new Date()) {
        throw new ConflictError('Cannot cancel a booking after the event has started');
      }

      // Conditional on CONFIRMED and not checked in: of several concurrent cancels, or a
      // cancel racing a check-in at the door, exactly one wins.
      const cancelled = await tx.booking.updateMany({
        where: { id: bookingId, status: 'CONFIRMED', checkedInAt: null },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      if (cancelled.count === 0) {
        const now = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
        throw new ConflictError(now.checkedInAt ? CHECKED_IN_CANNOT_CANCEL : 'Booking is already cancelled');
      }

      await tx.event.update({
        where: { id: booking.eventId },
        data: { seatsAvailable: { increment: booking.tickets } },
      });
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { event: true } });
    });
  }

  /** Throwing here rolls the transaction back, returning the seats just reserved. */
  private async assertWithinPersonalLimit(
    tx: Tx,
    userId: string,
    eventId: string,
    tickets: number,
  ): Promise<void> {
    const { _sum } = await tx.booking.aggregate({
      where: { userId, eventId, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    const held = _sum.tickets ?? 0;
    if (held + tickets > MAX_TICKETS_PER_USER_PER_EVENT) {
      throw new ConflictError(
        `You can hold at most ${MAX_TICKETS_PER_USER_PER_EVENT} tickets for this event; you already have ${held}`,
      );
    }
  }

  private findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<BookingWithEvent | null> {
    return this.db.booking.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
      include: { event: true },
    });
  }

  /** A key may only ever stand for one request; reusing it for another is a client bug. */
  private replay(
    earlier: BookingWithEvent,
    eventId: string,
    tickets: number,
    promoCode?: string,
  ): BookingResult {
    const samePromo = (earlier.promoCode ?? undefined) === (promoCode?.trim().toUpperCase() || undefined);
    if (earlier.eventId !== eventId || earlier.tickets !== tickets || !samePromo) {
      throw new UnprocessableEntityError(
        'This Idempotency-Key was already used for a different booking request',
      );
    }
    return { booking: earlier, replayed: true };
  }

  /** Works out which rule a failed conditional update broke, for a precise error message. */
  private async explainBookingFailure(tx: Tx, eventId: string, tickets: number, now: Date): Promise<Error> {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) return new NotFoundError('Event not found');
    if (event.cancelledAt) return new ConflictError('Event has been cancelled');
    if (event.dateTime <= now) return new ConflictError('Event has already started');
    if (event.seatsAvailable === 0) return new ConflictError('Event is sold out');
    return new ConflictError(
      `Only ${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'} available`,
    );
  }
}
