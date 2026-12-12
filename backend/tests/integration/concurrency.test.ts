import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';

/**
 * Stress tests for the seat-inventory invariant under parallel load:
 *   seatsAvailable + tickets held by CONFIRMED bookings == capacity
 * and seatsAvailable never goes negative, whatever interleaving Postgres picks.
 */
const app = createApp();
let users: TestUser[];
let admin: TestUser;

beforeEach(async () => {
  await resetDb();
  users = await Promise.all(Array.from({ length: 8 }, () => registerUser(app)));
  admin = await createAdmin(app);
});
afterAll(() => testDb.$disconnect());

const book = (user: TestUser, eventId: string, tickets: number) =>
  request(app)
    .post(`/api/events/${eventId}/book`)
    .set(...bearer(user.token))
    .send({ tickets });
const cancel = (user: TestUser, bookingId: string) =>
  request(app)
    .post(`/api/bookings/${bookingId}/cancel`)
    .set(...bearer(user.token));
const addSeats = (eventId: string, seats: number) =>
  request(app)
    .post(`/api/events/${eventId}/add-seats`)
    .set(...bearer(admin.token))
    .send({ seats });

async function inventory(eventId: string) {
  const event = await testDb.event.findUniqueOrThrow({ where: { id: eventId } });
  const held = await testDb.booking.aggregate({
    where: { eventId, status: 'CONFIRMED' },
    _sum: { tickets: true },
  });
  return { available: event.seatsAvailable, sold: held._sum.tickets ?? 0 };
}

describe('seat inventory under concurrent load', () => {
  it('never oversells when many users request different ticket counts at once', async () => {
    const event = await insertEvent({ seatsAvailable: 20 });
    const sizes = [1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7, 8]; // 80 tickets requested for 20 seats

    const results = await Promise.all(sizes.map((n, i) => book(users[i % users.length], event.id, n)));

    const won = results.filter((r) => r.status === 201);
    expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(true);
    const soldViaResponses = won.reduce((acc, r) => acc + r.body.tickets, 0);
    const { available, sold } = await inventory(event.id);
    expect(sold).toBe(soldViaResponses);
    expect(sold).toBeLessThanOrEqual(20);
    expect(available).toBeGreaterThanOrEqual(0);
    expect(available + sold).toBe(20);
  });

  it('sells out exactly when demand exceeds supply by single tickets', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) => book(users[i % users.length], event.id, 1)),
    );

    expect(results.filter((r) => r.status === 201)).toHaveLength(10);
    expect(await inventory(event.id)).toEqual({ available: 0, sold: 10 });
  });

  it('keeps the invariant when bookings and cancellations interleave', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const initial = await Promise.all(users.slice(0, 5).map((u) => book(u, event.id, 2)));
    expect(initial.every((r) => r.status === 201)).toBe(true); // sold out: 10 of 10

    const mixed = await Promise.all([
      ...initial.map((r, i) => cancel(users[i], r.body.id)),
      ...users.map((u) => book(u, event.id, 2)),
    ]);

    expect(mixed.every((r) => [200, 201, 409].includes(r.status))).toBe(true);
    const { available, sold } = await inventory(event.id);
    expect(available).toBeGreaterThanOrEqual(0);
    expect(available + sold).toBe(10);
  });

  it('keeps the invariant when an admin adds seats during a booking rush', async () => {
    const event = await insertEvent({ seatsAvailable: 5 });

    const results = await Promise.all([
      addSeats(event.id, 5),
      ...Array.from({ length: 15 }, (_, i) => book(users[i % users.length], event.id, 1)),
      addSeats(event.id, 5),
    ]);

    expect(results.filter((r) => r.status >= 500)).toHaveLength(0);
    const { available, sold } = await inventory(event.id);
    expect(available).toBeGreaterThanOrEqual(0);
    expect(available + sold).toBe(15);
  });

  it('lets only one of many concurrent cancels of the same booking return seats', async () => {
    const event = await insertEvent({ seatsAvailable: 3 });
    const booking = (await book(users[0], event.id, 3)).body;

    const results = await Promise.all(Array.from({ length: 10 }, () => cancel(users[0], booking.id)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    expect(await inventory(event.id)).toEqual({ available: 3, sold: 0 });
  });
});
