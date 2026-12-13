import { Event, PrismaClient, WaitlistEntry } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../errors/HttpError';
import { MAX_TICKETS_PER_USER_PER_EVENT } from '../bookings/booking.schemas';
import { Notice, Notifier, sendAll } from '../notifications/notifier';

/** One person's place in an event's queue. Position 1 is next in line. */
export interface WaitlistPlace {
  entry: WaitlistEntry;
  position: number;
  event: Event;
}

export interface JoinResult {
  place: WaitlistPlace;
  /** False when the person was already waiting, so their place is kept. */
  created: boolean;
}

type LockedEvent = Pick<Event, 'id' | 'dateTime' | 'seatsAvailable' | 'cancelledAt'>;

/**
 * Waitlist for sold-out events. When seats free up (a guest cancels or an admin
 * adds seats) everyone waiting is told at once and the list is cleared: the seats
 * then go to whoever books first, which keeps booking rules in one place.
 */
export class WaitlistService {
  constructor(
    private readonly db: PrismaClient,
    private readonly notifier?: Notifier,
  ) {}

  /**
   * Joining locks the event row, the same row a cancellation or add-seats updates,
   * so nobody can join a list that is being cleared and then wait for nothing.
   */
  async join(userId: string, eventId: string, now: Date = new Date()): Promise<JoinResult> {
    const { entry, created } = await this.db.$transaction(async (tx) => {
      const [event] = await tx.$queryRaw<LockedEvent[]>`
        SELECT "id", "dateTime", "seatsAvailable", "cancelledAt" FROM "Event"
        WHERE "id" = ${eventId} FOR UPDATE`;
      if (!event) throw new NotFoundError('Event not found');
      if (event.cancelledAt) throw new ConflictError('Event has been cancelled');
      if (event.dateTime <= now) throw new ConflictError('Event has already started');

      const existing = await tx.waitlistEntry.findUnique({
        where: { userId_eventId: { userId, eventId } },
      });
      if (existing) return { entry: existing, created: false };
      if (event.seatsAvailable > 0) throw new ConflictError('Seats are available, so you can book now');

      const { _sum } = await tx.booking.aggregate({
        where: { userId, eventId, status: 'CONFIRMED' },
        _sum: { tickets: true },
      });
      if ((_sum.tickets ?? 0) >= MAX_TICKETS_PER_USER_PER_EVENT) {
        throw new ConflictError('You already hold the most tickets allowed for this event');
      }
      return { entry: await tx.waitlistEntry.create({ data: { userId, eventId } }), created: true };
    });
    return { place: await this.place(entry), created };
  }

  async leave(userId: string, eventId: string): Promise<void> {
    const { count } = await this.db.waitlistEntry.deleteMany({ where: { userId, eventId } });
    if (count === 0) throw new NotFoundError('You are not on the waitlist for this event');
  }

  async listForUser(userId: string, now: Date = new Date()): Promise<WaitlistPlace[]> {
    // Once an event has started its waitlist means nothing, so it is left off.
    const entries = await this.db.waitlistEntry.findMany({
      where: { userId, event: { dateTime: { gt: now } } },
      orderBy: { createdAt: 'asc' },
    });
    return Promise.all(entries.map((entry) => this.place(entry)));
  }

  /**
   * Call after seats were returned to an event. If it has seats and is still on,
   * everyone waiting is told and the list is cleared. Never throws: the change that
   * freed the seats has already been saved.
   */
  async seatsFreed(eventId: string, now: Date = new Date()): Promise<void> {
    try {
      const event = await this.db.event.findUnique({ where: { id: eventId } });
      if (!event || event.cancelledAt || event.seatsAvailable === 0 || event.dateTime <= now) return;
      const removed = await this.db.$queryRaw<{ userId: string; createdAt: Date }[]>`
        DELETE FROM "WaitlistEntry" WHERE "eventId" = ${eventId}
        RETURNING "userId", "createdAt"`;
      if (removed.length === 0 || !this.notifier) return;
      const people = await this.peopleInOrder(removed);
      await sendAll(
        this.notifier,
        people.map((to) => seatsFreedNotice(to, event)),
      );
    } catch (err) {
      console.error('[waitlist] could not tell people about freed seats', err);
    }
  }

  private async peopleInOrder(rows: { userId: string; createdAt: Date }[]) {
    const users = await this.db.user.findMany({
      where: { id: { in: rows.map((r) => r.userId) } },
      select: { id: true, name: true, email: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return [...rows]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .flatMap((r) => {
        const user = byId.get(r.userId);
        return user ? [{ name: user.name, email: user.email }] : [];
      });
  }

  /** Earlier joiners first; the id breaks ties between people who joined in the same millisecond. */
  private async place(entry: WaitlistEntry): Promise<WaitlistPlace> {
    const [ahead, event] = await Promise.all([
      this.db.waitlistEntry.count({
        where: {
          eventId: entry.eventId,
          OR: [{ createdAt: { lt: entry.createdAt } }, { createdAt: entry.createdAt, id: { lt: entry.id } }],
        },
      }),
      this.db.event.findUniqueOrThrow({ where: { id: entry.eventId } }),
    ]);
    return { entry, position: ahead + 1, event };
  }
}

function seatsFreedNotice(to: { name: string; email: string }, event: Event): Notice {
  const seats = `${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'}`;
  return {
    to,
    subject: `Seats are available for ${event.name}`,
    body:
      `${seats} just became available for ${event.name} (${event.code}). ` +
      'Seats go to whoever books first, so book soon if you still want to go. ' +
      'You have been taken off the waitlist.',
  };
}
