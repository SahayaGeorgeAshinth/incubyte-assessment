import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';

const app = createApp();
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  await resetDb();
  alice = await registerUser(app);
  bob = await registerUser(app);
});
afterAll(() => testDb.$disconnect());

const book = (user: TestUser, eventId: string, tickets: number, key?: string) => {
  const req = request(app)
    .post(`/api/events/${eventId}/book`)
    .set(...bearer(user.token));
  if (key !== undefined) req.set('Idempotency-Key', key);
  return req.send({ tickets });
};
const seatsOf = async (eventId: string) =>
  (await testDb.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable;

describe('Idempotent booking (Idempotency-Key header)', () => {
  it('replays the original booking when the same key is sent again, without taking more seats', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const first = await book(alice, event.id, 2, 'checkout-1');
    const retry = await book(alice, event.id, 2, 'checkout-1');

    expect(first.status).toBe(201);
    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(retry.status).toBe(200);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.body.id).toBe(first.body.id);
    expect(await seatsOf(event.id)).toBe(8);
    expect(await testDb.booking.count()).toBe(1);
  });

  it('treats different keys as different bookings', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    await book(alice, event.id, 2, 'checkout-1');
    const second = await book(alice, event.id, 2, 'checkout-2');

    expect(second.status).toBe(201);
    expect(await seatsOf(event.id)).toBe(6);
    expect(await testDb.booking.count()).toBe(2);
  });

  it('scopes keys to the user, so two people can use the same key independently', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const mine = await book(alice, event.id, 1, 'same-key');
    const theirs = await book(bob, event.id, 1, 'same-key');

    expect(theirs.status).toBe(201);
    expect(theirs.body.id).not.toBe(mine.body.id);
    expect(await seatsOf(event.id)).toBe(8);
  });

  it('rejects reusing a key for a different request with 422 and changes nothing', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const other = await insertEvent({ seatsAvailable: 10 });
    await book(alice, event.id, 2, 'checkout-1');

    const moreTickets = await book(alice, event.id, 3, 'checkout-1');
    const otherEvent = await book(alice, other.id, 2, 'checkout-1');

    expect(moreTickets.status).toBe(422);
    expect(moreTickets.body.error).toBe(
      'This Idempotency-Key was already used for a different booking request',
    );
    expect(otherEvent.status).toBe(422);
    expect(await seatsOf(event.id)).toBe(8);
    expect(await seatsOf(other.id)).toBe(10);
    expect(await testDb.booking.count()).toBe(1);
  });

  it('books exactly once when many identical requests race', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const results = await Promise.all(
      Array.from({ length: 8 }, () => book(alice, event.id, 2, 'double-click')),
    );

    expect(results.every((r) => r.status === 200 || r.status === 201)).toBe(true);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(await seatsOf(event.id)).toBe(8);
    expect(await testDb.booking.count()).toBe(1);
  });

  it('does not remember a key when the booking failed, so the same key can succeed later', async () => {
    const event = await insertEvent({ seatsAvailable: 1 });

    const failed = await book(alice, event.id, 2, 'checkout-1');
    await testDb.event.update({ where: { id: event.id }, data: { seatsAvailable: 5 } });
    const retried = await book(alice, event.id, 2, 'checkout-1');

    expect(failed.status).toBe(409);
    expect(retried.status).toBe(201);
    expect(await seatsOf(event.id)).toBe(3);
  });

  it('replays the booking in its current state, even after it was cancelled', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    const first = await book(alice, event.id, 2, 'checkout-1');
    await request(app)
      .post(`/api/bookings/${first.body.id}/cancel`)
      .set(...bearer(alice.token));

    const retry = await book(alice, event.id, 2, 'checkout-1');

    expect(retry.status).toBe(200);
    expect(retry.body.status).toBe('CANCELLED');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it.each([
    ['empty', ''],
    ['too long', 'k'.repeat(101)],
    ['full of unsafe characters', 'key with spaces'],
  ])('rejects a key that is %s with 400', async (_label, key) => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const res = await book(alice, event.id, 1, key);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Idempotency-Key must be 1-100 letters, digits, "-", "_", "." or ":"');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('still books normally without a key', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const a = await book(alice, event.id, 1);
    const b = await book(alice, event.id, 1);

    expect([a.status, b.status]).toEqual([201, 201]);
    expect(await seatsOf(event.id)).toBe(8);
  });
});
