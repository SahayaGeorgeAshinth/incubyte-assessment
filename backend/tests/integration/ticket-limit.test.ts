import request from 'supertest';
import { createApp } from '../../src/app';
import { MAX_TICKETS_PER_USER_PER_EVENT } from '../../src/modules/bookings/booking.schemas';
import { resetDb, testDb } from '../helpers/db';
import { bearer, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';

const app = createApp();
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  await resetDb();
  alice = await registerUser(app);
  bob = await registerUser(app);
});
afterAll(() => testDb.$disconnect());

const book = (user: TestUser, eventId: string, tickets: number) =>
  request(app)
    .post(`/api/events/${eventId}/book`)
    .set(...bearer(user.token))
    .send({ tickets });
const seatsOf = async (eventId: string) =>
  (await testDb.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable;
const heldBy = async (userId: string, eventId: string) =>
  (
    await testDb.booking.aggregate({
      where: { userId, eventId, status: 'CONFIRMED' },
      _sum: { tickets: true },
    })
  )._sum.tickets ?? 0;

describe('Per-person ticket limit for one event', () => {
  it('is 10 tickets', () => {
    expect(MAX_TICKETS_PER_USER_PER_EVENT).toBe(10);
  });

  it('allows several bookings up to the limit in total', async () => {
    const event = await insertEvent({ seatsAvailable: 100 });

    expect((await book(alice, event.id, 6)).status).toBe(201);
    expect((await book(alice, event.id, 4)).status).toBe(201);
    expect(await heldBy(alice.id, event.id)).toBe(10);
  });

  it('rejects a booking that would take the person past the limit, and keeps the seats', async () => {
    const event = await insertEvent({ seatsAvailable: 100 });
    await book(alice, event.id, 8);

    const res = await book(alice, event.id, 3);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('You can hold at most 10 tickets for this event; you already have 8');
    expect(await seatsOf(event.id)).toBe(92);
    expect(await heldBy(alice.id, event.id)).toBe(8);
  });

  it('does not count cancelled bookings', async () => {
    const event = await insertEvent({ seatsAvailable: 100 });
    await insertBooking({
      userId: alice.id,
      eventId: event.id,
      tickets: 10,
      unitPrice: 20,
      status: 'CANCELLED',
    });

    expect((await book(alice, event.id, 10)).status).toBe(201);
  });

  it('counts each event and each person separately', async () => {
    const event = await insertEvent({ seatsAvailable: 100 });
    const other = await insertEvent({ seatsAvailable: 100 });
    await book(alice, event.id, 10);

    expect((await book(alice, other.id, 10)).status).toBe(201);
    expect((await book(bob, event.id, 10)).status).toBe(201);
  });

  it('holds under parallel requests from the same person', async () => {
    const event = await insertEvent({ seatsAvailable: 100 });

    const results = await Promise.all(Array.from({ length: 6 }, () => book(alice, event.id, 3)));

    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(await heldBy(alice.id, event.id)).toBe(9);
    expect(await seatsOf(event.id)).toBe(91);
  });
});
