import request from 'supertest';
import { createApp } from '../../src/app';
import { Notice, Notifier } from '../../src/modules/notifications/notifier';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';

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
let carol: TestUser;

beforeEach(async () => {
  await resetDb();
  notifier = new CapturingNotifier();
  app = createApp({ notifier });
  admin = await createAdmin(app);
  alice = await registerUser(app, { name: 'Alice', email: 'alice@example.com' });
  bob = await registerUser(app, { name: 'Bob', email: 'bob@example.com' });
  carol = await registerUser(app, { name: 'Carol', email: 'carol@example.com' });
});
afterAll(() => testDb.$disconnect());

const join = (user: TestUser, eventId: string) =>
  request(app)
    .post(`/api/events/${eventId}/waitlist`)
    .set(...bearer(user.token));
const leave = (user: TestUser, eventId: string) =>
  request(app)
    .delete(`/api/events/${eventId}/waitlist`)
    .set(...bearer(user.token));
const mine = (user: TestUser) =>
  request(app)
    .get('/api/waitlist/me')
    .set(...bearer(user.token));

/** A sold-out event whose only booking belongs to Carol. */
async function soldOut(name = 'Sold Out Show') {
  const event = await insertEvent({ name, seatsAvailable: 0 });
  const booking = await insertBooking({ userId: carol.id, eventId: event.id, tickets: 2, unitPrice: 20 });
  return { event, booking };
}

describe('POST /api/events/:id/waitlist', () => {
  it('puts people on a sold-out event’s waitlist in the order they joined', async () => {
    const { event } = await soldOut();

    const first = await join(alice, event.id);
    const second = await join(bob, event.id);

    expect(first.status).toBe(201);
    expect(first.body).toEqual({ eventId: event.id, position: 1, joinedAt: expect.any(String) });
    expect(second.body.position).toBe(2);
  });

  it('is safe to repeat: joining again keeps your place', async () => {
    const { event } = await soldOut();
    await join(alice, event.id);
    await join(bob, event.id);

    const again = await join(alice, event.id);

    expect(again.status).toBe(200);
    expect(again.body.position).toBe(1);
    expect(await testDb.waitlistEntry.count()).toBe(2);
  });

  it('sends people to book instead while seats are left', async () => {
    const event = await insertEvent({ seatsAvailable: 3 });
    const res = await join(alice, event.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Seats are available, so you can book now');
  });

  it('refuses cancelled, started and unknown events', async () => {
    const { event } = await soldOut();
    await request(app)
      .post(`/api/events/${event.id}/cancel`)
      .set(...bearer(admin.token))
      .send({});
    expect((await join(alice, event.id)).body.error).toBe('Event has been cancelled');

    const started = await insertEvent({ seatsAvailable: 0, dateTime: new Date(Date.now() - HOUR) });
    expect((await join(alice, started.id)).body.error).toBe('Event has already started');

    expect((await join(alice, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  it('refuses someone who already holds the most tickets allowed', async () => {
    const event = await insertEvent({ seatsAvailable: 0 });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 10, unitPrice: 20 });
    const res = await join(alice, event.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('You already hold the most tickets allowed for this event');
  });

  it('needs a signed-in user', async () => {
    const { event } = await soldOut();
    expect((await request(app).post(`/api/events/${event.id}/waitlist`)).status).toBe(401);
  });
});

describe('DELETE /api/events/:id/waitlist', () => {
  it('takes you off the list and moves the people behind you up', async () => {
    const { event } = await soldOut();
    await join(alice, event.id);
    await join(bob, event.id);

    expect((await leave(alice, event.id)).status).toBe(204);

    expect((await mine(bob)).body[0].position).toBe(1);
    const again = await leave(alice, event.id);
    expect(again.status).toBe(404);
    expect(again.body.error).toBe('You are not on the waitlist for this event');
  });
});

describe('GET /api/waitlist/me', () => {
  it('lists your waitlist places with the event and your position', async () => {
    const { event } = await soldOut('Jazz Night');
    await join(bob, event.id);
    await join(alice, event.id);

    const res = await mine(alice);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        eventId: event.id,
        position: 2,
        joinedAt: expect.any(String),
        event: expect.objectContaining({ id: event.id, name: 'Jazz Night', seatsAvailable: 0 }),
      },
    ]);
    expect((await mine(carol)).body).toEqual([]);
  });

  it('leaves events that have already started off your list', async () => {
    const { event } = await soldOut('Jazz Night');
    await join(alice, event.id);
    await testDb.event.update({ where: { id: event.id }, data: { dateTime: new Date(Date.now() - HOUR) } });

    const res = await mine(alice);

    expect(res.body).toEqual([]);
  });
});

describe('when seats free up', () => {
  it('tells everyone waiting when a guest cancels, and clears the list', async () => {
    const { event, booking } = await soldOut('Jazz Night');
    await join(alice, event.id);
    await join(bob, event.id);

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(...bearer(carol.token));

    expect(res.status).toBe(200);
    expect(notifier.sent.map((n) => n.to.email)).toEqual(['alice@example.com', 'bob@example.com']);
    expect(notifier.sent[0].subject).toBe('Seats are available for Jazz Night');
    expect(notifier.sent[0].body).toContain('2 seats');
    expect(await testDb.waitlistEntry.count()).toBe(0);
  });

  it('tells everyone waiting when an admin adds seats', async () => {
    const { event } = await soldOut('Jazz Night');
    await join(alice, event.id);

    await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats: 1 });

    expect(notifier.sent).toHaveLength(1);
    expect(notifier.sent[0].body).toContain('1 seat ');
    expect(await testDb.waitlistEntry.count()).toBe(0);
  });

  it('tells everyone waiting when an admin raises the seat count by editing the event', async () => {
    const { event } = await soldOut('Jazz Night');
    await join(alice, event.id);

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ seatsAvailable: 4 });

    expect(res.status).toBe(200);
    expect(notifier.sent.map((n) => n.to.email)).toEqual(['alice@example.com']);
    expect(notifier.sent[0].body).toContain('4 seats');
    expect(await testDb.waitlistEntry.count()).toBe(0);
  });

  it('keeps people waiting when an edit leaves the event sold out', async () => {
    const { event } = await soldOut('Jazz Night');
    await join(alice, event.id);

    await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ venue: 'Main Hall' });

    expect(notifier.sent).toHaveLength(0);
    expect(await testDb.waitlistEntry.count()).toBe(1);
  });

  it('tells waiting people when the event is cancelled instead', async () => {
    const { event } = await soldOut('Jazz Night');
    await join(alice, event.id);

    await request(app)
      .post(`/api/events/${event.id}/cancel`)
      .set(...bearer(admin.token))
      .send({ reason: 'Venue flooded' });

    const toAlice = notifier.sent.filter((n) => n.to.email === 'alice@example.com');
    expect(toAlice).toHaveLength(1);
    expect(toAlice[0].subject).toBe('Jazz Night has been cancelled');
    expect(toAlice[0].body).toContain('waitlist');
    expect(await testDb.waitlistEntry.count()).toBe(0);
  });

  it('still cancels the booking when a notice cannot be delivered', async () => {
    const failing: Notifier = { send: () => Promise.reject(new Error('mail down')) };
    const brokenApp = createApp({ notifier: failing });
    const { event, booking } = await soldOut();
    await join(alice, event.id);
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(brokenApp)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(...bearer(carol.token));

    spy.mockRestore();
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
  });
});

it('booking a ticket takes you off that event’s waitlist', async () => {
  const event = await insertEvent({ seatsAvailable: 2 });
  await testDb.waitlistEntry.create({ data: { userId: alice.id, eventId: event.id } });

  await request(app)
    .post(`/api/events/${event.id}/book`)
    .set(...bearer(alice.token))
    .send({ tickets: 1 });

  expect(await testDb.waitlistEntry.count()).toBe(0);
});

it('shows admins how many people are waiting for each event', async () => {
  const { event } = await soldOut();
  await join(alice, event.id);
  await join(bob, event.id);

  const res = await request(app)
    .get('/api/admin/stats')
    .set(...bearer(admin.token));

  expect(res.body.events.find((e: { id: string }) => e.id === event.id).waitlisted).toBe(2);
  expect(res.body.totals.waitlisted).toBe(2);
});

it('stops counting a waitlist once its event has started', async () => {
  const { event } = await soldOut();
  await join(alice, event.id);
  await testDb.event.update({ where: { id: event.id }, data: { dateTime: new Date(Date.now() - HOUR) } });

  const res = await request(app)
    .get('/api/admin/stats')
    .set(...bearer(admin.token));

  expect(res.body.events.find((e: { id: string }) => e.id === event.id).waitlisted).toBe(0);
  expect(res.body.totals.waitlisted).toBe(0);
});
