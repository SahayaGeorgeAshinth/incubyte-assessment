import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';

const app = createApp();
const HOUR = 60 * 60 * 1000;
let admin: TestUser;
let alice: TestUser;

beforeEach(async () => {
  await resetDb();
  admin = await createAdmin(app);
  alice = await registerUser(app, { name: 'Alice Smith', email: 'alice@example.com' });
});
afterAll(() => testDb.$disconnect());

const checkIn = (user: TestUser | null, eventId: string, body: unknown) => {
  const req = request(app)
    .post(`/api/admin/events/${eventId}/check-in`)
    .send(body as object);
  return user ? req.set(...bearer(user.token)) : req;
};
const undo = (user: TestUser | null, eventId: string, bookingId: string) => {
  const req = request(app).delete(`/api/admin/events/${eventId}/check-in/${bookingId}`);
  return user ? req.set(...bearer(user.token)) : req;
};
const checkedInAt = async (bookingId: string) =>
  (await testDb.booking.findUniqueOrThrow({ where: { id: bookingId } })).checkedInAt;

describe('POST /api/admin/events/:id/check-in', () => {
  it('checks in a ticket from its QR code and reports the door count', async () => {
    const event = await insertEvent({ name: 'Gig' });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 3, unitPrice: 10 });

    const res = await checkIn(admin, event.id, { code: `TICKETHIVE:${booking.id}` });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      result: 'CHECKED_IN',
      ticket: {
        bookingId: booking.id,
        ref: booking.id.slice(0, 8).toUpperCase(),
        name: 'Alice Smith',
        email: 'alice@example.com',
        tickets: 2,
        checkedInAt: expect.any(String),
      },
      totals: { checkedInTickets: 2, totalTickets: 5 },
    });
    expect(await checkedInAt(booking.id)).toEqual(new Date(res.body.ticket.checkedInAt));
  });

  it('accepts the bare booking id, any letter case and surrounding spaces', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const res = await checkIn(admin, event.id, { code: `  ${booking.id.toUpperCase()}\n` });

    expect(res.status).toBe(200);
    expect(res.body.result).toBe('CHECKED_IN');
  });

  it('accepts the ticket link that the QR code holds, from any TicketHive address', async () => {
    const event = await insertEvent();
    const one = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });
    const two = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });

    const live = await checkIn(admin, event.id, {
      code: `https://tickethive.example.com/check-in/${one.id}`,
    });
    const local = await checkIn(admin, event.id, {
      code: ` HTTP://localhost:5173/check-in/${two.id.toUpperCase()}/ `,
    });

    expect(live.status).toBe(200);
    expect(live.body.result).toBe('CHECKED_IN');
    expect(local.status).toBe(200);
    expect(local.body.ticket.bookingId).toBe(two.id);
  });

  it('refuses a link that is not a TicketHive ticket link', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    for (const code of [
      `https://pay.example.com/refund/${booking.id}`,
      `https://example.com/check-in/${booking.id}?next=/admin`,
      `https://example.com/check-in/${booking.id}/extra`,
      `ftp://example.com/check-in/${booking.id}`,
      `https://example.com/check-in/not-a-booking`,
    ]) {
      const res = await checkIn(admin, event.id, { code });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('This is not a TicketHive ticket');
    }
    expect(await checkedInAt(booking.id)).toBeNull();
  });

  it('accepts the 8-character reference printed on the ticket', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const res = await checkIn(admin, event.id, { code: booking.id.slice(0, 8).toUpperCase() });

    expect(res.status).toBe(200);
    expect(res.body.ticket.bookingId).toBe(booking.id);
  });

  it('asks for the full code when a short reference matches more than one booking', async () => {
    const event = await insertEvent();
    const ids = ['abcdef12-0000-4000-8000-000000000001', 'abcdef12-0000-4000-8000-000000000002'];
    for (const id of ids) {
      await testDb.booking.create({
        data: { id, userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10, totalPrice: 10 },
      });
    }

    const res = await checkIn(admin, event.id, { code: 'ABCDEF12' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('More than one booking has this reference; scan the QR code instead');
    expect(await testDb.booking.count({ where: { checkedInAt: { not: null } } })).toBe(0);
  });

  it('reports a second scan of the same ticket without checking it in again', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });
    const first = await checkIn(admin, event.id, { code: booking.id });

    const second = await checkIn(admin, event.id, { code: booking.id });

    expect(second.status).toBe(200);
    expect(second.body.result).toBe('ALREADY_CHECKED_IN');
    expect(second.body.ticket.checkedInAt).toBe(first.body.ticket.checkedInAt);
    expect(second.body.totals).toEqual({ checkedInTickets: 2, totalTickets: 2 });
  });

  it('lets exactly one of several simultaneous scans check the ticket in', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const results = await Promise.all(
      Array.from({ length: 6 }, () => checkIn(admin, event.id, { code: booking.id })),
    );

    expect(results.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect(results.filter((r) => r.body.result === 'CHECKED_IN')).toHaveLength(1);
    expect(new Set(results.map((r) => r.body.ticket.checkedInAt)).size).toBe(1);
  });

  it('refuses a cancelled booking', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({
      userId: alice.id,
      eventId: event.id,
      tickets: 1,
      unitPrice: 10,
      status: 'CANCELLED',
    });

    const res = await checkIn(admin, event.id, { code: booking.id });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('This booking was cancelled');
    expect(await checkedInAt(booking.id)).toBeNull();
  });

  it('refuses a ticket for a different event and names that event', async () => {
    const here = await insertEvent({ name: 'Gig' });
    const elsewhere = await insertEvent({ name: 'Jazz Night', code: 'JAZZ-1' });
    const booking = await insertBooking({
      userId: alice.id,
      eventId: elsewhere.id,
      tickets: 1,
      unitPrice: 10,
    });

    const res = await checkIn(admin, here.id, { code: booking.id });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('This ticket is for Jazz Night (JAZZ-1), not this event');
    expect(await checkedInAt(booking.id)).toBeNull();
  });

  it('does not find a reference that belongs to another event', async () => {
    const here = await insertEvent();
    const elsewhere = await insertEvent();
    const booking = await insertBooking({
      userId: alice.id,
      eventId: elsewhere.id,
      tickets: 1,
      unitPrice: 10,
    });

    const res = await checkIn(admin, here.id, { code: booking.id.slice(0, 8) });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No booking for this event matches that ticket');
  });

  it('returns 404 for a well-formed code that matches no booking', async () => {
    const event = await insertEvent();

    const res = await checkIn(admin, event.id, { code: 'TICKETHIVE:00000000-0000-4000-8000-000000000000' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No booking for this event matches that ticket');
  });

  it.each([
    ['an empty code', { code: '   ' }, 'Enter or scan a ticket code'],
    ['a missing code', {}, 'Enter or scan a ticket code'],
    ['a code that is not text', { code: 12345678 }, 'Enter or scan a ticket code'],
    [
      'a QR code from somewhere else',
      { code: 'https://example.com/promo' },
      'This is not a TicketHive ticket',
    ],
    ['a reference that is too short', { code: 'ABC' }, 'This is not a TicketHive ticket'],
    ['an absurdly long code', { code: 'A'.repeat(500) }, 'This is not a TicketHive ticket'],
  ])('rejects %s with 400', async (_label, body, message) => {
    const event = await insertEvent();

    const res = await checkIn(admin, event.id, body);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(message);
  });

  it('closes check-in a day after the event starts', async () => {
    const event = await insertEvent({ dateTime: new Date(Date.now() - 25 * HOUR) });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const res = await checkIn(admin, event.id, { code: booking.id });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Check-in for this event has closed');
  });

  it('still allows check-in after the doors open and the event has started', async () => {
    const event = await insertEvent({ dateTime: new Date(Date.now() - HOUR) });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    expect((await checkIn(admin, event.id, { code: booking.id })).body.result).toBe('CHECKED_IN');
  });

  it('returns 404 for an unknown event', async () => {
    const res = await checkIn(admin, '00000000-0000-4000-8000-000000000000', { code: 'ABCDEF12' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Event not found');
  });

  it('is for admins only', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    expect((await checkIn(alice, event.id, { code: booking.id })).status).toBe(403);
    expect((await checkIn(null, event.id, { code: booking.id })).status).toBe(401);
    expect(await checkedInAt(booking.id)).toBeNull();
  });
});

describe('GET /api/admin/tickets/:bookingId', () => {
  const look = (user: TestUser | null, bookingId: string) => {
    const req = request(app).get(`/api/admin/tickets/${bookingId}`);
    return user ? req.set(...bearer(user.token)) : req;
  };

  it('shows door staff whose ticket it is and which event it is for, without checking it in', async () => {
    const event = await insertEvent({ name: 'Rock Night', code: 'ROCK-1', venue: 'Arena' });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 3, unitPrice: 10 });

    const res = await look(admin, booking.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ticket: {
        bookingId: booking.id,
        ref: booking.id.slice(0, 8).toUpperCase(),
        name: 'Alice Smith',
        email: 'alice@example.com',
        tickets: 3,
        status: 'CONFIRMED',
        checkedInAt: null,
      },
      event: {
        id: event.id,
        code: 'ROCK-1',
        name: 'Rock Night',
        venue: 'Arena',
        dateTime: event.dateTime.toISOString(),
        cancelledAt: null,
      },
    });
    expect(await checkedInAt(booking.id)).toBeNull();
  });

  it('shows a cancelled booking and an earlier check-in as they are', async () => {
    const event = await insertEvent();
    const cancelled = await insertBooking({
      userId: alice.id,
      eventId: event.id,
      tickets: 1,
      unitPrice: 10,
      status: 'CANCELLED',
    });
    const used = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });
    await checkIn(admin, event.id, { code: used.id });

    expect((await look(admin, cancelled.id)).body.ticket.status).toBe('CANCELLED');
    expect((await look(admin, used.id)).body.ticket.checkedInAt).toEqual(expect.any(String));
  });

  it('returns 404 when no booking matches, including for text that is not a booking id', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-booking']) {
      const res = await look(admin, id);
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('No booking matches this ticket');
    }
  });

  it('is for admins only', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    expect((await look(alice, booking.id)).status).toBe(403);
    expect((await look(null, booking.id)).status).toBe(401);
  });
});

describe('DELETE /api/admin/events/:id/check-in/:bookingId', () => {
  it('undoes a check-in made by mistake', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });
    await checkIn(admin, event.id, { code: booking.id });

    const res = await undo(admin, event.id, booking.id);

    expect(res.status).toBe(200);
    expect(res.body.ticket).toMatchObject({ bookingId: booking.id, checkedInAt: null });
    expect(res.body.totals).toEqual({ checkedInTickets: 0, totalTickets: 2 });
    expect(await checkedInAt(booking.id)).toBeNull();
    expect((await checkIn(admin, event.id, { code: booking.id })).body.result).toBe('CHECKED_IN');
  });

  it('is harmless for a ticket that was never checked in', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const res = await undo(admin, event.id, booking.id);

    expect(res.status).toBe(200);
    expect(res.body.ticket.checkedInAt).toBeNull();
  });

  it('returns 404 for a booking of another event or no booking at all', async () => {
    const event = await insertEvent();
    const other = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: other.id, tickets: 1, unitPrice: 10 });

    expect((await undo(admin, event.id, booking.id)).status).toBe(404);
    expect((await undo(admin, event.id, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await undo(admin, event.id, 'not-a-uuid')).status).toBe(404);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await undo(
      admin,
      '00000000-0000-4000-8000-000000000000',
      '00000000-0000-4000-8000-000000000001',
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Event not found');
  });

  it('counts nothing for an event whose only booking was cancelled', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({
      userId: alice.id,
      eventId: event.id,
      tickets: 2,
      unitPrice: 10,
      status: 'CANCELLED',
    });

    const res = await undo(admin, event.id, booking.id);

    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({ checkedInTickets: 0, totalTickets: 0 });
    expect((await testDb.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('CANCELLED');
  });

  it('is for admins only', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    expect((await undo(alice, event.id, booking.id)).status).toBe(403);
    expect((await undo(null, event.id, booking.id)).status).toBe(401);
  });
});

describe('check-in and the rest of the app', () => {
  it('stops a checked-in booking from being cancelled, so its seats are not resold', async () => {
    const event = await insertEvent({ seatsAvailable: 5 });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });
    await checkIn(admin, event.id, { code: booking.id });

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(...bearer(alice.token));

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Cannot cancel a booking that has been checked in');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(5);
  });

  it('lets a cancel and a scan that arrive together never both succeed', async () => {
    const event = await insertEvent({ seatsAvailable: 50 });
    for (let round = 0; round < 8; round++) {
      const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });
      const before = (await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable;

      const [cancelRes, scanRes] = await Promise.all([
        request(app)
          .post(`/api/bookings/${booking.id}/cancel`)
          .set(...bearer(alice.token)),
        checkIn(admin, event.id, { code: booking.id }),
      ]);

      const after = await testDb.booking.findUniqueOrThrow({ where: { id: booking.id } });
      const seats = (await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable;
      if (cancelRes.status === 200) {
        expect(scanRes.status).toBe(409);
        expect(after).toMatchObject({ status: 'CANCELLED', checkedInAt: null });
        expect(seats).toBe(before + 1);
      } else {
        expect(cancelRes.body.error).toBe('Cannot cancel a booking that has been checked in');
        expect(scanRes.body.result).toBe('CHECKED_IN');
        expect(after.status).toBe('CONFIRMED');
        expect(after.checkedInAt).not.toBeNull();
        expect(seats).toBe(before);
      }
    }
  });

  it('shows the check-in time on the guest’s own booking', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });
    const scan = await checkIn(admin, event.id, { code: booking.id });

    const res = await request(app)
      .get('/api/bookings/me')
      .set(...bearer(alice.token));

    expect(res.body[0].checkedInAt).toBe(scan.body.ticket.checkedInAt);
  });

  it('marks who has arrived on the attendee list and in its CSV', async () => {
    const event = await insertEvent({ code: 'GIG-1' });
    const arrived = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });
    await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 10 });
    const scan = await checkIn(admin, event.id, { code: arrived.id });

    const list = await request(app)
      .get(`/api/admin/events/${event.id}/attendees`)
      .set(...bearer(admin.token));
    const csv = await request(app)
      .get(`/api/admin/events/${event.id}/attendees?format=csv`)
      .set(...bearer(admin.token));

    expect(list.body.checkedInTickets).toBe(2);
    expect(list.body.attendees.map((a: { checkedInAt: string | null }) => a.checkedInAt)).toEqual([
      scan.body.ticket.checkedInAt,
      null,
    ]);
    const [header, first, second] = csv.text.split('\r\n');
    expect(header).toBe('Booking ID,Name,Email,Tickets,Booked at,Checked in at');
    expect(first.endsWith(`,${scan.body.ticket.checkedInAt}`)).toBe(true);
    expect(second.endsWith(',')).toBe(true);
  });
});
