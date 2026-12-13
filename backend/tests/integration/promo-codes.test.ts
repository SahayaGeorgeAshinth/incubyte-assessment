import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';

const DAY = 24 * 60 * 60 * 1000;
const app = createApp();
let admin: TestUser;
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  await resetDb();
  admin = await createAdmin(app);
  alice = await registerUser(app, { name: 'Alice', email: 'alice@example.com' });
  bob = await registerUser(app, { name: 'Bob', email: 'bob@example.com' });
});
afterAll(() => testDb.$disconnect());

const createCode = (body: object, user: TestUser = admin) =>
  request(app)
    .post('/api/admin/promo-codes')
    .set(...bearer(user.token))
    .send(body);
const listCodes = (user: TestUser = admin) =>
  request(app)
    .get('/api/admin/promo-codes')
    .set(...bearer(user.token));
const book = (user: TestUser, eventId: string, body: object, key?: string) => {
  const req = request(app)
    .post(`/api/events/${eventId}/book`)
    .set(...bearer(user.token));
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};
const check = (user: TestUser, eventId: string, body: object) =>
  request(app)
    .post(`/api/events/${eventId}/promo-check`)
    .set(...bearer(user.token))
    .send(body);

describe('admin promo codes', () => {
  it('creates a code in capitals and lists it with its usage', async () => {
    const event = await insertEvent({ name: 'Jazz Night' });

    const res = await createCode({ code: ' early-bird ', percentOff: 20, eventId: event.id, maxUses: 50 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      code: 'EARLY-BIRD',
      percentOff: 20,
      eventId: event.id,
      eventName: 'Jazz Night',
      maxUses: 50,
      usedCount: 0,
      expiresAt: null,
      active: true,
      createdAt: expect.any(String),
    });
    const list = await listCodes();
    expect(list.status).toBe(200);
    expect(list.body).toEqual([res.body]);
  });

  it('refuses a code that already exists, whatever its case', async () => {
    await createCode({ code: 'SAVE10', percentOff: 10 });

    const res = await createCode({ code: 'save10', percentOff: 15 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Promo code SAVE10 already exists');
  });

  it.each([
    [{ code: 'AB', percentOff: 10 }, 'Code must be 3-32 letters, digits, "-" or "_"'],
    [{ code: 'NO SPACES', percentOff: 10 }, 'Code must be 3-32 letters, digits, "-" or "_"'],
    [{ code: 'ZERO', percentOff: 0 }, 'Discount must be between 1% and 100%'],
    [{ code: 'TOOMUCH', percentOff: 101 }, 'Discount must be between 1% and 100%'],
    [{ code: 'HALF', percentOff: 12.5 }, 'Discount must be a whole percentage'],
    [{ code: 'NONE', percentOff: 10, maxUses: 0 }, 'Uses must be at least 1'],
    [
      { code: 'OLD', percentOff: 10, expiresAt: new Date(Date.now() - DAY).toISOString() },
      'Expiry must be in the future',
    ],
    [
      { code: 'FEB30', percentOff: 10, expiresAt: '2030-02-30T23:59:00Z' },
      'Expiry must be a valid ISO 8601 date',
    ],
  ])('validates %j', async (body, message) => {
    const res = await createCode(body);
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { message: string }) => d.message)).toContain(message);
  });

  it('refuses a code for an unknown event', async () => {
    const res = await createCode({
      code: 'GHOST',
      percentOff: 10,
      eventId: '00000000-0000-4000-8000-000000000000',
    });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Event not found');
  });

  it('switches a code off, after which it no longer works', async () => {
    const event = await insertEvent({ price: 100 });
    const { body: code } = await createCode({ code: 'STOPME', percentOff: 10 });

    const off = await request(app)
      .post(`/api/admin/promo-codes/${code.id}/deactivate`)
      .set(...bearer(admin.token));

    expect(off.status).toBe(200);
    expect(off.body.active).toBe(false);
    const res = await book(alice, event.id, { tickets: 1, promoCode: 'STOPME' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Promo code STOPME is no longer active');
  });

  it('is for admins only', async () => {
    expect((await createCode({ code: 'MINE', percentOff: 10 }, alice)).status).toBe(403);
    expect((await listCodes(alice)).status).toBe(403);
  });
});

describe('using a promo code', () => {
  it('previews the discount before booking, rounded to the paisa', async () => {
    const event = await insertEvent({ price: 99.99 });
    await createCode({ code: 'SAVE15', percentOff: 15 });

    const res = await check(alice, event.id, { code: 'save15', tickets: 3 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      code: 'SAVE15',
      percentOff: 15,
      subtotal: 299.97,
      discount: 45,
      total: 254.97,
    });
  });

  it('does not preview a discount for an event that cannot be booked', async () => {
    const started = await insertEvent({ dateTime: new Date(Date.now() - 60_000) });
    const cancelled = await insertEvent();
    await testDb.event.update({ where: { id: cancelled.id }, data: { cancelledAt: new Date() } });
    await createCode({ code: 'ANY10', percentOff: 10 });

    const late = await check(alice, started.id, { code: 'ANY10', tickets: 1 });
    const off = await check(alice, cancelled.id, { code: 'ANY10', tickets: 1 });

    expect(late.status).toBe(409);
    expect(late.body.error).toBe('Event has already started');
    expect(off.status).toBe(409);
    expect(off.body.error).toBe('Event has been cancelled');
  });

  it('charges the discounted total, records the code and counts a use', async () => {
    const event = await insertEvent({ price: 200, seatsAvailable: 10 });
    await createCode({ code: 'TWENTY', percentOff: 20, eventId: event.id });

    const res = await book(alice, event.id, { tickets: 2, promoCode: ' twenty ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ unitPrice: 200, totalPrice: 320, discount: 80, promoCode: 'TWENTY' });
    const [code] = (await listCodes()).body;
    expect(code.usedCount).toBe(1);
  });

  it('books at full price without a code, and shows no discount', async () => {
    const event = await insertEvent({ price: 50 });
    const res = await book(alice, event.id, { tickets: 2 });
    expect(res.body).toMatchObject({ totalPrice: 100, discount: 0, promoCode: null });
  });

  it('can make tickets free', async () => {
    const event = await insertEvent({ price: 75 });
    await createCode({ code: 'COMP', percentOff: 100 });
    const res = await book(alice, event.id, { tickets: 1, promoCode: 'COMP' });
    expect(res.body).toMatchObject({ totalPrice: 0, discount: 75 });
  });

  it('refuses a bad code and leaves the seats unsold', async () => {
    const event = await insertEvent({ seatsAvailable: 5 });
    const other = await insertEvent();
    await createCode({ code: 'OTHERONLY', percentOff: 10, eventId: other.id });
    await createCode({ code: 'ONCE', percentOff: 10, maxUses: 1 });
    await book(bob, event.id, { tickets: 1, promoCode: 'ONCE' });
    const expired = await createCode({
      code: 'SOON',
      percentOff: 10,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await testDb.promoCode.update({
      where: { id: expired.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const cases: [string, string][] = [
      ['NOPE', 'Promo code NOPE is not valid'],
      ['OTHERONLY', 'Promo code OTHERONLY is not valid for this event'],
      ['ONCE', 'Promo code ONCE has been used up'],
      ['SOON', 'Promo code SOON has expired'],
    ];
    for (const [code, message] of cases) {
      const res = await book(alice, event.id, { tickets: 2, promoCode: code });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(message);
      const preview = await check(alice, event.id, { code, tickets: 2 });
      expect(preview.status).toBe(400);
      expect(preview.body.error).toBe(message);
    }
    const after = await testDb.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(after.seatsAvailable).toBe(4);
    expect(await testDb.booking.count({ where: { userId: alice.id } })).toBe(0);
  });

  it('gives the last use of a code to exactly one of two people booking at once', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });
    await createCode({ code: 'LASTONE', percentOff: 50, maxUses: 1 });

    const results = await Promise.all([
      book(alice, event.id, { tickets: 1, promoCode: 'LASTONE' }),
      book(bob, event.id, { tickets: 1, promoCode: 'LASTONE' }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    const after = await testDb.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(after.seatsAvailable).toBe(9);
    const [code] = (await listCodes()).body;
    expect(code.usedCount).toBe(1);
  });

  it('replays a retried booking with the same code, and refuses the key for a different code', async () => {
    const event = await insertEvent({ price: 100 });
    await createCode({ code: 'RETRY', percentOff: 10 });

    const first = await book(alice, event.id, { tickets: 1, promoCode: 'RETRY' }, 'key-1');
    const again = await book(alice, event.id, { tickets: 1, promoCode: 'retry' }, 'key-1');
    const changed = await book(alice, event.id, { tickets: 1 }, 'key-1');

    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
    expect(changed.status).toBe(422);
    const [code] = (await listCodes()).body;
    expect(code.usedCount).toBe(1);
  });

  it('counts discounted totals as revenue on the sales dashboard', async () => {
    const event = await insertEvent({ price: 100 });
    await createCode({ code: 'HALF', percentOff: 50 });
    await book(alice, event.id, { tickets: 2, promoCode: 'HALF' });

    const stats = await request(app)
      .get('/api/admin/stats')
      .set(...bearer(admin.token));

    expect(stats.body.totals.revenue).toBe(100);
  });
});
