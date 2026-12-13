import { Event, Prisma, PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../errors/HttpError';
import { Notice, Notifier, sendAll } from '../notifications/notifier';
import { WaitlistService } from '../waitlist/waitlist.service';
import { formatNoticeDate } from '../notifications/noticeDate';
import { CreateEventInput, MAX_SEATS, SearchEventsQuery, UpdateEventInput } from './event.schemas';

/** Escapes LIKE wildcards so user input like "%" or "_" matches literally. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

/** Soonest first; name breaks ties so the order is stable. */
const CHRONOLOGICAL: Prisma.EventOrderByWithRelationInput[] = [{ dateTime: 'asc' }, { name: 'asc' }];

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export const EVENT_CANCELLED = 'Event has been cancelled';
export const EVENT_STARTED_EDIT = 'Cannot edit an event that has already started';

/** What an organiser cancellation did, for the admin who asked for it. */
export interface EventCancellation {
  event: Event;
  cancelledBookings: number;
  releasedTickets: number;
}

/** Business logic for events. Admin checks happen in the routing layer. */
export class EventService {
  constructor(
    private readonly db: PrismaClient,
    private readonly notifier?: Notifier,
    private readonly waitlist?: WaitlistService,
  ) {}

  async create(input: CreateEventInput): Promise<Event> {
    try {
      return await this.db.event.create({ data: input });
    } catch (err) {
      throw this.translateUniqueCode(err, input.code);
    }
  }

  listUpcoming(): Promise<Event[]> {
    return this.db.event.findMany({
      where: { dateTime: { gt: new Date() }, cancelledAt: null },
      orderBy: CHRONOLOGICAL,
    });
  }

  search(query: SearchEventsQuery): Promise<Event[]> {
    const dateTime: Prisma.DateTimeFilter = {};
    if (!query.includePast) dateTime.gt = new Date();
    if (query.from) dateTime.gte = query.from;
    if (query.to) dateTime.lte = query.to;

    const price: Prisma.DecimalFilter = {};
    if (query.minPrice !== undefined) price.gte = query.minPrice;
    if (query.maxPrice !== undefined) price.lte = query.maxPrice;

    return this.db.event.findMany({
      where: {
        ...(query.name && { name: { contains: escapeLike(query.name), mode: 'insensitive' } }),
        ...(query.venue && { venue: { contains: escapeLike(query.venue), mode: 'insensitive' } }),
        ...(query.category && { category: query.category }),
        dateTime,
        price,
        // "includePast" is the admin's everything view, so it also shows cancelled events.
        ...(!query.includePast && { cancelledAt: null }),
      },
      orderBy: CHRONOLOGICAL,
    });
  }

  async getById(id: string): Promise<Event> {
    const event = await this.db.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundError('Event not found');
    return event;
  }

  /**
   * Once an event has started it is a record of what happened, like add-seats and
   * cancel, so its seats, price and date can no longer change.
   */
  async update(id: string, input: UpdateEventInput): Promise<Event> {
    const event = await this.getById(id);
    if (event.cancelledAt) throw new ConflictError(EVENT_CANCELLED);
    if (event.dateTime.getTime() <= Date.now()) throw new ConflictError(EVENT_STARTED_EDIT);
    let updated: Event;
    try {
      // Both conditions in the where clause: an edit racing a cancellation can't revive
      // the event, and one landing just as doors open can't change a started event.
      updated = await this.db.event.update({
        where: { id, cancelledAt: null, dateTime: { gt: new Date() } },
        data: input,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        const current = await this.getById(id);
        throw new ConflictError(current.cancelledAt ? EVENT_CANCELLED : EVENT_STARTED_EDIT);
      }
      throw this.translateUniqueCode(err, input.code);
    }
    // Raising the seat count of a sold-out event frees seats, so the waitlist hears about it.
    if (input.seatsAvailable !== undefined && updated.seatsAvailable > event.seatsAvailable) {
      await this.waitlist?.seatsFreed(id);
    }
    return updated;
  }

  /**
   * Deleting an upcoming event would silently void tickets people paid for, so it
   * is refused while confirmed bookings exist. Otherwise its bookings go with it.
   */
  async delete(id: string): Promise<void> {
    const event = await this.getById(id);
    if (event.dateTime > new Date()) {
      const confirmed = await this.db.booking.count({ where: { eventId: id, status: 'CONFIRMED' } });
      if (confirmed > 0) {
        throw new ConflictError('Cannot delete an upcoming event with confirmed bookings');
      }
    }
    await this.db.event.delete({ where: { id } });
  }

  /** One conditional update, so two admins adding seats at once can't jointly pass the cap. */
  async addSeats(id: string, seats: number): Promise<Event> {
    const { count } = await this.db.event.updateMany({
      where: {
        id,
        cancelledAt: null,
        dateTime: { gt: new Date() },
        seatsAvailable: { lte: MAX_SEATS - seats },
      },
      data: { seatsAvailable: { increment: seats } },
    });
    const event = await this.getById(id);
    if (count === 1) {
      await this.waitlist?.seatsFreed(id);
      return event;
    }
    if (event.cancelledAt) throw new ConflictError(EVENT_CANCELLED);
    if (event.dateTime.getTime() <= Date.now()) {
      throw new ConflictError('Cannot add seats to an event that has already started');
    }
    throw new ConflictError(
      `An event can have at most ${MAX_SEATS} seats available; it has ${event.seatsAvailable}`,
    );
  }

  /**
   * Organiser cancellation of an upcoming event. Marking the event comes first and
   * locks its row, so a booking racing this either commits before (and is then
   * cancelled here) or waits and is refused. Bookings are cancelled with one
   * UPDATE ... RETURNING, so a guest cancelling at the same moment is never counted twice.
   */
  async cancel(id: string, reason: string | null, now: Date = new Date()): Promise<EventCancellation> {
    const outcome = await this.db.$transaction(async (tx) => {
      const marked = await tx.event.updateMany({
        where: { id, cancelledAt: null, dateTime: { gt: now } },
        data: { cancelledAt: now, cancellationReason: reason },
      });
      if (marked.count === 0) {
        const existing = await tx.event.findUnique({ where: { id } });
        if (!existing) throw new NotFoundError('Event not found');
        if (existing.cancelledAt) throw new ConflictError('Event is already cancelled');
        throw new ConflictError('Cannot cancel an event that has already started');
      }

      const cancelled = await tx.$queryRaw<{ userId: string; tickets: number }[]>`
        UPDATE "Booking" SET "status" = 'CANCELLED', "cancelledAt" = ${now}
        WHERE "eventId" = ${id} AND "status" = 'CONFIRMED'
        RETURNING "userId", "tickets"`;
      const releasedTickets = cancelled.reduce((total, b) => total + b.tickets, 0);
      const event = await tx.event.update({
        where: { id },
        data: { seatsAvailable: { increment: releasedTickets } },
      });
      const bookerIds = new Set(cancelled.map((b) => b.userId));
      const waiting = await tx.$queryRaw<{ userId: string }[]>`
        DELETE FROM "WaitlistEntry" WHERE "eventId" = ${id} RETURNING "userId"`;
      const waiterIds = waiting.map((w) => w.userId).filter((userId) => !bookerIds.has(userId));
      const person = { id: true, name: true, email: true } as const;
      const [guests, waiters] = await Promise.all([
        tx.user.findMany({ where: { id: { in: [...bookerIds] } }, select: person }),
        tx.user.findMany({ where: { id: { in: waiterIds } }, select: person }),
      ]);
      return { event, cancelledBookings: cancelled.length, releasedTickets, guests, waiters };
    });

    const { guests, waiters, ...result } = outcome;
    if (this.notifier) {
      await sendAll(this.notifier, [
        ...guests.map((g) => cancellationNotice(g, result.event, 'booking')),
        ...waiters.map((w) => cancellationNotice(w, result.event, 'waitlist')),
      ]);
    }
    return result;
  }

  private translateUniqueCode(err: unknown, code?: string): unknown {
    return isUniqueViolation(err) ? new ConflictError(`Event code "${code}" already exists`) : err;
  }
}

function cancellationNotice(
  person: { name: string; email: string },
  event: Event,
  had: 'booking' | 'waitlist',
): Notice {
  const reason = event.cancellationReason ? ` Reason: ${event.cancellationReason}.` : '';
  const outcome =
    had === 'booking'
      ? 'Your booking has been cancelled and its tickets released.'
      : 'Your place on its waitlist has been removed.';
  return {
    to: { name: person.name, email: person.email },
    subject: `${event.name} has been cancelled`,
    body: `The organiser cancelled ${event.name} (${event.code}), which was due on ${formatNoticeDate(event.dateTime)}.${reason} ${outcome}`,
  };
}
