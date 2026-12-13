import { PrismaClient } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../../errors/HttpError';

/** The text encoded in every ticket's QR code, followed by the booking id. */
export const TICKET_CODE_PREFIX = 'TICKETHIVE:';
/** How long after an event starts its door list stays open. */
export const CHECK_IN_CLOSES_AFTER_MS = 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHORT_REF = /^[0-9a-f]{8}$/;
/** What a ticket QR holds: a link to the door page, on whichever address the app runs. */
const TICKET_LINK =
  /^https?:\/\/[^/?#\s@]+\/check-in\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/;
const MAX_CODE_LENGTH = 200;
const NO_MATCH = 'No booking for this event matches that ticket';

export type TicketCode = { kind: 'id'; id: string } | { kind: 'ref'; ref: string };

/**
 * Reads what a scanner or a person typed: the QR link, the older TICKETHIVE: text, the bare
 * booking id, or the 8-character reference shown on the ticket. Letter case and surrounding
 * spaces are ignored. Only the booking id is taken from a link, so its host never matters.
 */
export function parseTicketCode(raw: unknown): TicketCode {
  if (typeof raw !== 'string' || raw.trim() === '') throw new BadRequestError('Enter or scan a ticket code');
  let code = raw.trim().toLowerCase();
  if (code.length > MAX_CODE_LENGTH) throw new BadRequestError('This is not a TicketHive ticket');
  const prefix = TICKET_CODE_PREFIX.toLowerCase();
  if (code.startsWith(prefix)) code = code.slice(prefix.length).trim();
  const link = TICKET_LINK.exec(code);
  if (link) return { kind: 'id', id: link[1] };
  if (UUID.test(code)) return { kind: 'id', id: code };
  if (SHORT_REF.test(code)) return { kind: 'ref', ref: code };
  throw new BadRequestError('This is not a TicketHive ticket');
}

/** One ticket as door staff see it after opening its link, before they check it in. */
export interface TicketLookup {
  ticket: {
    bookingId: string;
    ref: string;
    name: string;
    email: string;
    tickets: number;
    status: 'CONFIRMED' | 'CANCELLED';
    checkedInAt: string | null;
  };
  event: {
    id: string;
    code: string;
    name: string;
    venue: string;
    dateTime: string;
    cancelledAt: string | null;
  };
}

export type CheckInResult = 'CHECKED_IN' | 'ALREADY_CHECKED_IN' | 'NOT_CHECKED_IN';

export interface CheckInResponse {
  result: CheckInResult;
  ticket: {
    bookingId: string;
    ref: string;
    name: string;
    email: string;
    tickets: number;
    checkedInAt: string | null;
  };
  totals: { checkedInTickets: number; totalTickets: number };
}

/** Checks guests in at the door. Each confirmed booking can be checked in once. */
export class CheckInService {
  constructor(private readonly db: PrismaClient) {}

  async checkIn(eventId: string, rawCode: unknown, now: Date = new Date()): Promise<CheckInResponse> {
    const code = parseTicketCode(rawCode);
    const event = await this.db.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundError('Event not found');
    if (event.cancelledAt) throw new ConflictError('Event has been cancelled');
    if (now.getTime() > event.dateTime.getTime() + CHECK_IN_CLOSES_AFTER_MS) {
      throw new ConflictError('Check-in for this event has closed');
    }

    const bookingId = await this.resolve(eventId, code);
    // Conditional update: of several scans of one ticket, exactly one checks it in,
    // and a ticket cancelled at the same moment is never checked in.
    const updated = await this.db.booking.updateMany({
      where: { id: bookingId, eventId, status: 'CONFIRMED', checkedInAt: null },
      data: { checkedInAt: now },
    });
    const booking = await this.db.booking.findUniqueOrThrow({ where: { id: bookingId } });
    if (updated.count === 0 && booking.status === 'CANCELLED') {
      throw new ConflictError('This booking was cancelled');
    }
    return this.respond(updated.count === 1 ? 'CHECKED_IN' : 'ALREADY_CHECKED_IN', eventId, bookingId);
  }

  /** Shows one ticket and its event. Reads only: opening a link never checks anyone in. */
  async lookup(bookingId: string): Promise<TicketLookup> {
    const id = bookingId.trim().toLowerCase();
    const booking = UUID.test(id)
      ? await this.db.booking.findUnique({
          where: { id },
          include: { event: true, user: { select: { name: true, email: true } } },
        })
      : null;
    if (!booking) throw new NotFoundError('No booking matches this ticket');
    const { event } = booking;
    return {
      ticket: {
        bookingId: booking.id,
        ref: booking.id.slice(0, 8).toUpperCase(),
        name: booking.user.name,
        email: booking.user.email,
        tickets: booking.tickets,
        status: booking.status,
        checkedInAt: booking.checkedInAt ? booking.checkedInAt.toISOString() : null,
      },
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        dateTime: event.dateTime.toISOString(),
        cancelledAt: event.cancelledAt ? event.cancelledAt.toISOString() : null,
      },
    };
  }

  /** Reverses a mistaken check-in. Harmless if the ticket was never checked in. */
  async undo(eventId: string, bookingId: string): Promise<CheckInResponse> {
    const event = await this.db.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundError('Event not found');
    const booking = await this.db.booking.findFirst({ where: { id: bookingId, eventId } });
    if (!booking) throw new NotFoundError(NO_MATCH);
    await this.db.booking.update({ where: { id: booking.id }, data: { checkedInAt: null } });
    return this.respond('NOT_CHECKED_IN', eventId, booking.id);
  }

  private async resolve(eventId: string, code: TicketCode): Promise<string> {
    if (code.kind === 'ref') {
      const matches = await this.db.booking.findMany({
        where: { eventId, id: { startsWith: code.ref } },
        select: { id: true },
        take: 2,
      });
      if (matches.length === 0) throw new NotFoundError(NO_MATCH);
      if (matches.length > 1) {
        throw new ConflictError('More than one booking has this reference; scan the QR code instead');
      }
      return matches[0].id;
    }
    const booking = await this.db.booking.findUnique({ where: { id: code.id }, include: { event: true } });
    if (!booking) throw new NotFoundError(NO_MATCH);
    if (booking.eventId !== eventId) {
      throw new ConflictError(
        `This ticket is for ${booking.event.name} (${booking.event.code}), not this event`,
      );
    }
    return booking.id;
  }

  private async respond(result: CheckInResult, eventId: string, bookingId: string): Promise<CheckInResponse> {
    const [booking, all, arrived] = await Promise.all([
      this.db.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: { user: { select: { name: true, email: true } } },
      }),
      this.db.booking.aggregate({ where: { eventId, status: 'CONFIRMED' }, _sum: { tickets: true } }),
      this.db.booking.aggregate({
        where: { eventId, status: 'CONFIRMED', checkedInAt: { not: null } },
        _sum: { tickets: true },
      }),
    ]);
    return {
      result,
      ticket: {
        bookingId: booking.id,
        ref: booking.id.slice(0, 8).toUpperCase(),
        name: booking.user.name,
        email: booking.user.email,
        tickets: booking.tickets,
        checkedInAt: booking.checkedInAt ? booking.checkedInAt.toISOString() : null,
      },
      totals: { checkedInTickets: arrived._sum.tickets ?? 0, totalTickets: all._sum.tickets ?? 0 },
    };
  }
}
