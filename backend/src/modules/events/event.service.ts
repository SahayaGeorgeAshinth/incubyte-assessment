import { Event, Prisma, PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../errors/HttpError';
import { CreateEventInput, MAX_SEATS, SearchEventsQuery, UpdateEventInput } from './event.schemas';

/** Escapes LIKE wildcards so user input like "%" or "_" matches literally. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

/** Soonest first; name breaks ties so the order is stable. */
const CHRONOLOGICAL: Prisma.EventOrderByWithRelationInput[] = [{ dateTime: 'asc' }, { name: 'asc' }];

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** Business logic for events. Admin checks happen in the routing layer. */
export class EventService {
  constructor(private readonly db: PrismaClient) {}

  async create(input: CreateEventInput): Promise<Event> {
    try {
      return await this.db.event.create({ data: input });
    } catch (err) {
      throw this.translateUniqueCode(err, input.code);
    }
  }

  listUpcoming(): Promise<Event[]> {
    return this.db.event.findMany({
      where: { dateTime: { gt: new Date() } },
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
      },
      orderBy: CHRONOLOGICAL,
    });
  }

  async getById(id: string): Promise<Event> {
    const event = await this.db.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundError('Event not found');
    return event;
  }

  async update(id: string, input: UpdateEventInput): Promise<Event> {
    await this.getById(id);
    try {
      return await this.db.event.update({ where: { id }, data: input });
    } catch (err) {
      throw this.translateUniqueCode(err, input.code);
    }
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

  /** Atomic increment, so concurrent bookings and seat additions never lose updates. */
  /** One conditional update, so two admins adding seats at once can't jointly pass the cap. */
  async addSeats(id: string, seats: number): Promise<Event> {
    const { count } = await this.db.event.updateMany({
      where: { id, dateTime: { gt: new Date() }, seatsAvailable: { lte: MAX_SEATS - seats } },
      data: { seatsAvailable: { increment: seats } },
    });
    const event = await this.getById(id);
    if (count === 1) return event;
    if (event.dateTime.getTime() <= Date.now()) {
      throw new ConflictError('Cannot add seats to an event that has already started');
    }
    throw new ConflictError(
      `An event can have at most ${MAX_SEATS} seats available; it has ${event.seatsAvailable}`,
    );
  }

  private translateUniqueCode(err: unknown, code?: string): unknown {
    return isUniqueViolation(err) ? new ConflictError(`Event code "${code}" already exists`) : err;
  }
}
