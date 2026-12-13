import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { daysFromNow, insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';

const app = createApp();
let alice: TestUser;
let bob: TestUser;
let admin: TestUser;

beforeEach(async () => {
  await resetDb();
  alice = await registerUser(app);
  bob = await registerUser(app);
  admin = await createAdmin(app);
});
afterAll(() => testDb.$disconnect());

const book = (user: TestUser, eventId: string, body: unknown) =>
  request(app)
    .post(`/api/events/${eventId}/book`)
    .set(...bearer(user.token))
    .send(body as object);
const cancel = (user: TestUser, bookingId: string) =>
  request(app)
    .post(`/api/bookings/${bookingId}/cancel`)
    .set(...bearer(user.token));
const seatsOf = async (eventId: string) =>
  (await testDb.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable;

describe('POST /api/events/:id/book', () => {
  it('creates a confirmed booking, priced at the current ticket price, and decrements seats', async () => {
    const event = await insertEvent({ price: 19.99, seatsAvailable: 10 });

    const res = await book(alice, event.id, { tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      userId: alice.id,
      eventId: event.id,
      tickets: 3,
      unitPrice: 19.99,
      totalPrice: 59.97,
      discount: 0,
      promoCode: null,
      status: 'CONFIRMED',
      bookedAt: expect.any(String),
      cancelledAt: null,
      checkedInAt: null,
      event: expect.objectContaining({ id: event.id, seatsAvailable: 7 }),
    });
    expect(await seatsOf(event.id)).toBe(7);
  });

  it('allows booking every remaining seat', async () => {
    const event = await insertEvent({ seatsAvailable: 4 });

    const res = await book(alice, event.id, { tickets: 4 });

    expect(res.status).toBe(201);
    expect(await seatsOf(event.id)).toBe(0);
  });

  it('rejects more tickets than seats available with 409 and leaves seats unchanged', async () => {
    const event = await insertEvent({ seatsAvailable: 2 });

    const res = await book(alice, event.id, { tickets: 3 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Only 2 seats available');
    expect(await seatsOf(event.id)).toBe(2);
    expect(await testDb.booking.count()).toBe(0);
  });

  it('rejects booking a sold-out event', async () => {
    const event = await insertEvent({ seatsAvailable: 0 });

    const res = await book(alice, event.id, { tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Event is sold out');
  });

  it.each([
    ['zero', 0],
    ['negative', -2],
    ['fractional', 1.5],
    ['a numeric string', '2'],
    ['null', null],
    ['missing', undefined],
    ['above the per-booking limit of 10', 11],
  ])('rejects %s tickets with 400 and leaves seats unchanged', async (_label, tickets) => {
    const event = await insertEvent({ seatsAvailable: 50 });

    const res = await book(alice, event.id, { tickets });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'tickets' })]));
    expect(await seatsOf(event.id)).toBe(50);
    expect(await testDb.booking.count()).toBe(0);
  });

  it('rejects booking an event that has already started', async () => {
    const event = await insertEvent({ dateTime: new Date(daysFromNow(-1)), seatsAvailable: 10 });

    const res = await book(alice, event.id, { tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Event has already started');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await book(alice, '00000000-0000-0000-0000-000000000000', { tickets: 1 });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Event not found');
  });

  it('requires authentication', async () => {
    const event = await insertEvent();

    const res = await request(app).post(`/api/events/${event.id}/book`).send({ tickets: 1 });

    expect(res.status).toBe(401);
  });

  it('never oversells under concurrent requests', async () => {
    const event = await insertEvent({ seatsAvailable: 5 });

    const results = await Promise.all(
      Array.from({ length: 12 }, () => book(alice, event.id, { tickets: 1 })),
    );

    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
    expect(await seatsOf(event.id)).toBe(0);
    expect(await testDb.booking.count()).toBe(5);
  });
});

describe('GET /api/bookings/me', () => {
  it("returns only the caller's bookings, newest first, with event details", async () => {
    const first = await insertEvent({ name: 'First' });
    const second = await insertEvent({ name: 'Second' });
    await book(alice, first.id, { tickets: 1 });
    await book(bob, first.id, { tickets: 2 });
    await book(alice, second.id, { tickets: 2 });

    const res = await request(app)
      .get('/api/bookings/me')
      .set(...bearer(alice.token));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((b: { event: { name: string } }) => b.event.name)).toEqual(['Second', 'First']);
    expect(res.body.every((b: { userId: string }) => b.userId === alice.id)).toBe(true);
  });

  it('keeps the price paid even if the ticket price changes later', async () => {
    const event = await insertEvent({ price: 10 });
    await book(alice, event.id, { tickets: 2 });
    await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ price: 99 });

    const res = await request(app)
      .get('/api/bookings/me')
      .set(...bearer(alice.token));

    expect(res.body[0]).toMatchObject({ unitPrice: 10, totalPrice: 20 });
    expect(res.body[0].event.price).toBe(99);
  });

  it('returns an empty list for a user with no bookings', async () => {
    const res = await request(app)
      .get('/api/bookings/me')
      .set(...bearer(bob.token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels the booking and returns its tickets to the event', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const booking = (await book(alice, event.id, { tickets: 4 })).body;

    const res = await cancel(alice, booking.id);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: booking.id, status: 'CANCELLED', cancelledAt: expect.any(String) });
    expect(res.body.event.seatsAvailable).toBe(10);
    expect(await seatsOf(event.id)).toBe(10);
  });

  it("forbids cancelling someone else's booking, even for an admin", async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const booking = (await book(alice, event.id, { tickets: 2 })).body;

    const byBob = await cancel(bob, booking.id);
    const byAdmin = await cancel(admin, booking.id);

    expect(byBob.status).toBe(403);
    expect(byBob.body.error).toBe('You can only cancel your own bookings');
    expect(byAdmin.status).toBe(403);
    expect(await seatsOf(event.id)).toBe(8);
  });

  it('rejects cancelling the same booking twice without returning seats twice', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const booking = (await book(alice, event.id, { tickets: 3 })).body;
    await cancel(alice, booking.id);

    const res = await cancel(alice, booking.id);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Booking is already cancelled');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('returns seats only once when the same cancel is sent concurrently', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const booking = (await book(alice, event.id, { tickets: 3 })).body;

    const results = await Promise.all(Array.from({ length: 5 }, () => cancel(alice, booking.id)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('rejects cancelling once the event has started', async () => {
    const event = await insertEvent({ dateTime: new Date(daysFromNow(-1)), seatsAvailable: 5 });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 20 });

    const res = await cancel(alice, booking.id);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Cannot cancel a booking after the event has started');
    expect(await seatsOf(event.id)).toBe(5);
  });

  it.each(['00000000-0000-0000-0000-000000000000', 'nope'])(
    'returns 404 for unknown booking %s',
    async (id) => {
      const res = await cancel(alice, id);

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Booking not found');
    },
  );
});

describe('deleting events that have bookings', () => {
  it('refuses to delete an upcoming event with confirmed bookings', async () => {
    const event = await insertEvent();
    await book(alice, event.id, { tickets: 1 });

    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(...bearer(admin.token));

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Cannot delete an upcoming event with confirmed bookings');
  });

  it('deletes an event whose bookings are all cancelled, together with those bookings', async () => {
    const event = await insertEvent();
    const booking = (await book(alice, event.id, { tickets: 1 })).body;
    await cancel(alice, booking.id);

    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(...bearer(admin.token));

    expect(res.status).toBe(204);
    expect(await testDb.booking.count()).toBe(0);
  });
});
