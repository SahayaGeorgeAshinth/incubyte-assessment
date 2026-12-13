import request from 'supertest';
import { createApp } from '../../src/app';
import { Notice, Notifier } from '../../src/modules/notifications/notifier';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';
import { formatNoticeDate } from '../../src/modules/notifications/noticeDate';

class CapturingNotifier implements Notifier {
  sent: Notice[] = [];
  async send(notice: Notice): Promise<void> {
    this.sent.push(notice);
  }
}

const HOUR = 60 * 60 * 1000;
let notifier: CapturingNotifier;
let app: ReturnType<typeof createApp>;
let admin: TestUser;
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  await resetDb();
  notifier = new CapturingNotifier();
  app = createApp({ notifier });
  admin = await createAdmin(app);
  alice = await registerUser(app, { name: 'Alice', email: 'alice@example.com' });
  bob = await registerUser(app, { name: 'Bob', email: 'bob@example.com' });
});
afterAll(() => testDb.$disconnect());

const cancelEvent = (user: TestUser, eventId: string, body: object = {}) =>
  request(app)
    .post(`/api/events/${eventId}/cancel`)
    .set(...bearer(user.token))
    .send(body);

describe('POST /api/events/:id/cancel', () => {
  it('cancels the event and every confirmed booking, and returns the seats', async () => {
    const event = await insertEvent({ name: 'Rain Fest', seatsAvailable: 10 });
    const a = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 20 });
    const b = await insertBooking({ userId: bob.id, eventId: event.id, tickets: 3, unitPrice: 20 });
    const earlier = await insertBooking({
      userId: bob.id,
      eventId: event.id,
      tickets: 1,
      unitPrice: 20,
      status: 'CANCELLED',
    });

    const res = await cancelEvent(admin, event.id, { reason: '  Storm warning  ' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      event: { id: event.id, cancelledAt: expect.any(String), cancellationReason: 'Storm warning' },
      cancelledBookings: 2,
      releasedTickets: 5,
    });
    const bookings = await testDb.booking.findMany({ where: { id: { in: [a.id, b.id] } } });
    expect(bookings.every((x) => x.status === 'CANCELLED' && x.cancelledAt)).toBe(true);
    expect((await testDb.booking.findUniqueOrThrow({ where: { id: earlier.id } })).cancelledAt).toBeNull();
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(15);
  });

  it('tells each affected guest once, with the reason', async () => {
    const event = await insertEvent({ name: 'Rain Fest' });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 20 });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 20 });
    await insertBooking({
      userId: bob.id,
      eventId: event.id,
      tickets: 1,
      unitPrice: 20,
      status: 'CANCELLED',
    });

    await cancelEvent(admin, event.id, { reason: 'Storm warning' });

    expect(notifier.sent).toHaveLength(1);
    expect(notifier.sent[0]).toMatchObject({
      to: { email: 'alice@example.com', name: 'Alice' },
      subject: 'Rain Fest has been cancelled',
    });
    expect(notifier.sent[0].body).toContain('Storm warning');
    expect(notifier.sent[0].body).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(notifier.sent[0].body).toContain(
      `The organiser cancelled Rain Fest (${event.code}), which was due on ${formatNoticeDate(event.dateTime)}.`,
    );
  });

  it('works without a reason, and treats a blank reason as none', async () => {
    const event = await insertEvent();
    const res = await cancelEvent(admin, event.id, { reason: '   ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ event: { cancellationReason: null }, cancelledBookings: 0 });
  });

  it('keeps the reason on one line, so it reads cleanly in notices and logs', async () => {
    const event = await insertEvent({ dateTime: new Date(Date.now() + 48 * HOUR) });

    const res = await cancelEvent(admin, event.id, { reason: 'Venue\nflooded\r\n\tsorry' });

    expect(res.status).toBe(200);
    expect(res.body.event.cancellationReason).toBe('Venue flooded sorry');
  });

  it('rejects a reason over 500 characters', async () => {
    const event = await insertEvent();
    const res = await cancelEvent(admin, event.id, { reason: 'x'.repeat(501) });
    expect(res.status).toBe(400);
  });

  it('refuses to cancel twice, an event that has started, or an unknown event', async () => {
    const event = await insertEvent();
    await cancelEvent(admin, event.id);
    expect((await cancelEvent(admin, event.id)).body).toEqual({ error: 'Event is already cancelled' });

    const started = await insertEvent({ dateTime: new Date(Date.now() - HOUR) });
    const res = await cancelEvent(admin, started.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Cannot cancel an event that has already started');

    expect((await cancelEvent(admin, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  it('is for admins only', async () => {
    const event = await insertEvent();
    expect((await cancelEvent(alice, event.id)).status).toBe(403);
    expect((await request(app).post(`/api/events/${event.id}/cancel`)).status).toBe(401);
  });
});

describe('a cancelled event', () => {
  let eventId: string;
  beforeEach(async () => {
    const event = await insertEvent({ name: 'Rain Fest' });
    eventId = event.id;
    await insertBooking({ userId: alice.id, eventId, tickets: 2, unitPrice: 20 });
    await cancelEvent(admin, eventId, { reason: 'Storm warning' });
  });

  it('drops out of the listing and search, but can still be opened', async () => {
    const list = await request(app)
      .get('/api/events')
      .set(...bearer(alice.token));
    expect(list.body).toEqual([]);
    const search = await request(app)
      .get('/api/events/search?name=rain')
      .set(...bearer(alice.token));
    expect(search.body).toEqual([]);
    const one = await request(app)
      .get(`/api/events/${eventId}`)
      .set(...bearer(alice.token));
    expect(one.body).toMatchObject({ cancelledAt: expect.any(String), cancellationReason: 'Storm warning' });
  });

  it('cannot be booked', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set(...bearer(bob.token))
      .send({ tickets: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Event has been cancelled');
  });

  it('cannot be edited, given more seats or checked in, but can be deleted', async () => {
    const edit = await request(app)
      .put(`/api/events/${eventId}`)
      .set(...bearer(admin.token))
      .send({ name: 'Sunny Fest' });
    expect(edit.status).toBe(409);
    expect(edit.body.error).toBe('Event has been cancelled');

    const seats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats: 5 });
    expect(seats.status).toBe(409);
    expect(seats.body.error).toBe('Event has been cancelled');

    const booking = await testDb.booking.findFirstOrThrow({ where: { eventId } });
    const door = await request(app)
      .post(`/api/admin/events/${eventId}/check-in`)
      .set(...bearer(admin.token))
      .send({ code: booking.id });
    expect(door.status).toBe(409);
    expect(door.body.error).toBe('Event has been cancelled');

    const del = await request(app)
      .delete(`/api/events/${eventId}`)
      .set(...bearer(admin.token));
    expect(del.status).toBe(204);
  });

  it("shows on the guest's bookings with the organiser's reason", async () => {
    const res = await request(app)
      .get('/api/bookings/me')
      .set(...bearer(alice.token));
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      status: 'CANCELLED',
      event: { cancelledAt: expect.any(String), cancellationReason: 'Storm warning' },
    });
  });

  it('is not counted as upcoming on the sales dashboard', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set(...bearer(admin.token));
    expect(res.body.totals.upcomingEvents).toBe(0);
    expect(res.body.events[0]).toMatchObject({ cancelled: true, seatsSold: 0, cancelledBookings: 1 });
  });
});

describe('cancelling while people are booking', () => {
  it('never leaves a confirmed booking on a cancelled event', async () => {
    const event = await insertEvent({ seatsAvailable: 100 });
    const users = await Promise.all(
      Array.from({ length: 8 }, (_, i) => registerUser(app, { email: `racer${i}@example.com` })),
    );

    await Promise.all([
      ...users.map((u) =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set(...bearer(u.token))
          .send({ tickets: 1 }),
      ),
      cancelEvent(admin, event.id),
    ]);

    const confirmed = await testDb.booking.count({ where: { eventId: event.id, status: 'CONFIRMED' } });
    expect(confirmed).toBe(0);
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(100);
  });
});
