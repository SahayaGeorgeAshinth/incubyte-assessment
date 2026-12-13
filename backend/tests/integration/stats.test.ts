import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';

const app = createApp();
let admin: TestUser;
let alice: TestUser;

beforeEach(async () => {
  await resetDb();
  admin = await createAdmin(app);
  alice = await registerUser(app);
});
afterAll(() => testDb.$disconnect());

const getStats = (user?: TestUser) => {
  const req = request(app).get('/api/admin/stats');
  return user ? req.set(...bearer(user.token)) : req;
};

describe('GET /api/admin/stats', () => {
  it('requires authentication', async () => {
    const res = await getStats();
    expect(res.status).toBe(401);
  });

  it('is forbidden for regular users', async () => {
    const res = await getStats(alice);
    expect(res.status).toBe(403);
  });

  it('returns zeroed totals and no events when nothing exists', async () => {
    const res = await getStats(admin);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      totals: {
        events: 0,
        upcomingEvents: 0,
        ticketsSold: 0,
        seatsAvailable: 0,
        revenue: 0,
        confirmedBookings: 0,
        cancelledBookings: 0,
        waitlisted: 0,
        occupancyRate: 0,
      },
      events: [],
    });
  });

  it('reports seats sold, revenue and occupancy per event from confirmed bookings only', async () => {
    // 6 sold (4 + 2 confirmed), 4 left => capacity 10, occupancy 0.6
    const event = await insertEvent({ code: 'ROCK', name: 'Rock Night', price: 25, seatsAvailable: 4 });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 4, unitPrice: 20 });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 25 });
    await insertBooking({
      userId: alice.id,
      eventId: event.id,
      tickets: 3,
      unitPrice: 25,
      status: 'CANCELLED',
    });

    const res = await getStats(admin);

    expect(res.status).toBe(200);
    expect(res.body.events).toEqual([
      {
        id: event.id,
        code: 'ROCK',
        name: 'Rock Night',
        dateTime: event.dateTime.toISOString(),
        cancelled: false,
        price: 25,
        seatsSold: 6,
        seatsAvailable: 4,
        capacity: 10,
        occupancyRate: 0.6,
        revenue: 130, // 4 * 20 (price at booking time) + 2 * 25
        confirmedBookings: 2,
        cancelledBookings: 1,
        waitlisted: 0,
      },
    ]);
  });

  it('aggregates totals across all events and counts only future ones as upcoming', async () => {
    const past = await insertEvent({
      dateTime: new Date(Date.now() - 86_400_000),
      price: 10,
      seatsAvailable: 0,
    });
    const future = await insertEvent({ price: 15.5, seatsAvailable: 7 });
    await insertBooking({ userId: alice.id, eventId: past.id, tickets: 5, unitPrice: 10 });
    await insertBooking({ userId: alice.id, eventId: future.id, tickets: 3, unitPrice: 15.5 });

    const res = await getStats(admin);

    expect(res.body.totals).toEqual({
      events: 2,
      upcomingEvents: 1,
      ticketsSold: 8,
      seatsAvailable: 7,
      revenue: 96.5,
      confirmedBookings: 2,
      cancelledBookings: 0,
      waitlisted: 0,
      occupancyRate: 0.5333, // 8 / 15, rounded to 4 places
    });
  });

  it('reports zero occupancy for an event with no capacity instead of dividing by zero', async () => {
    await insertEvent({ seatsAvailable: 0 });

    const res = await getStats(admin);

    expect(res.body.events[0]).toEqual(
      expect.objectContaining({ capacity: 0, occupancyRate: 0, seatsSold: 0 }),
    );
    expect(res.body.totals.occupancyRate).toBe(0);
  });

  it('orders events by date, soonest first', async () => {
    const later = await insertEvent({ dateTime: new Date(Date.now() + 20 * 86_400_000) });
    const sooner = await insertEvent({ dateTime: new Date(Date.now() + 2 * 86_400_000) });

    const res = await getStats(admin);

    expect(res.body.events.map((e: { id: string }) => e.id)).toEqual([sooner.id, later.id]);
  });
});
