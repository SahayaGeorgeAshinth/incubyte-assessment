import { Prisma, PrismaClient } from '@prisma/client';

export interface EventStats {
  id: string;
  code: string;
  name: string;
  dateTime: string;
  /** True when the organiser cancelled the event. */
  cancelled: boolean;
  price: number;
  seatsSold: number;
  seatsAvailable: number;
  capacity: number;
  occupancyRate: number;
  revenue: number;
  confirmedBookings: number;
  cancelledBookings: number;
  /** People on the waitlist for this event. */
  waitlisted: number;
}

export interface StatsTotals {
  events: number;
  upcomingEvents: number;
  ticketsSold: number;
  seatsAvailable: number;
  revenue: number;
  confirmedBookings: number;
  cancelledBookings: number;
  waitlisted: number;
  occupancyRate: number;
}

export interface AdminStats {
  totals: StatsTotals;
  events: EventStats[];
}

/** Share of capacity sold, rounded to 4 decimal places; 0 when there is no capacity. */
export const occupancy = (sold: number, capacity: number): number =>
  capacity === 0 ? 0 : Math.round((sold / capacity) * 10_000) / 10_000;

/**
 * Read-only sales reporting for admins. Capacity is derived as seats still
 * available plus tickets held by confirmed bookings, so it stays correct after
 * add-seats and cancellations without storing a separate counter. Revenue uses
 * each booking's stored total, i.e. the price at booking time.
 */
export class StatsService {
  constructor(private readonly db: PrismaClient) {}

  async overview(now: Date = new Date()): Promise<AdminStats> {
    const [events, grouped, waiting] = await Promise.all([
      this.db.event.findMany({ orderBy: [{ dateTime: 'asc' }, { code: 'asc' }] }),
      this.db.booking.groupBy({
        by: ['eventId', 'status'],
        _sum: { tickets: true, totalPrice: true },
        _count: { _all: true },
      }),
      // A waitlist stops meaning anything once its event has started.
      this.db.waitlistEntry.groupBy({
        by: ['eventId'],
        where: { event: { dateTime: { gt: now } } },
        _count: { _all: true },
      }),
    ]);
    const waitlistByEvent = new Map(waiting.map((w) => [w.eventId, w._count._all]));

    const key = (eventId: string, status: string) => `${eventId}:${status}`;
    const byKey = new Map(grouped.map((g) => [key(g.eventId, g.status), g]));

    const rows: EventStats[] = events.map((event) => {
      const confirmed = byKey.get(key(event.id, 'CONFIRMED'));
      const cancelled = byKey.get(key(event.id, 'CANCELLED'));
      const seatsSold = confirmed?._sum.tickets ?? 0;
      const capacity = seatsSold + event.seatsAvailable;
      return {
        id: event.id,
        code: event.code,
        name: event.name,
        dateTime: event.dateTime.toISOString(),
        cancelled: event.cancelledAt !== null,
        price: event.price.toNumber(),
        seatsSold,
        seatsAvailable: event.seatsAvailable,
        capacity,
        occupancyRate: occupancy(seatsSold, capacity),
        revenue: (confirmed?._sum.totalPrice ?? new Prisma.Decimal(0)).toNumber(),
        confirmedBookings: confirmed?._count._all ?? 0,
        cancelledBookings: cancelled?._count._all ?? 0,
        waitlisted: waitlistByEvent.get(event.id) ?? 0,
      };
    });

    const sum = (pick: (row: EventStats) => number) => rows.reduce((acc, row) => acc + pick(row), 0);
    const ticketsSold = sum((r) => r.seatsSold);
    const seatsAvailable = sum((r) => r.seatsAvailable);
    const revenue = rows
      .reduce((acc, r) => acc.add(r.revenue), new Prisma.Decimal(0))
      .toDecimalPlaces(2)
      .toNumber();

    return {
      totals: {
        events: rows.length,
        upcomingEvents: events.filter((e) => e.dateTime > now && !e.cancelledAt).length,
        ticketsSold,
        seatsAvailable,
        revenue,
        confirmedBookings: sum((r) => r.confirmedBookings),
        cancelledBookings: sum((r) => r.cancelledBookings),
        waitlisted: sum((r) => r.waitlisted),
        occupancyRate: occupancy(ticketsSold, ticketsSold + seatsAvailable),
      },
      events: rows,
    };
  }
}
