import request from 'supertest';
import { createApp } from '../../src/app';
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

const download = (user: TestUser | null, bookingId: string) => {
  const req = request(app).get(`/api/bookings/${bookingId}/calendar.ics`);
  return user ? req.set(...bearer(user.token)) : req;
};

describe('GET /api/bookings/:id/calendar.ics', () => {
  it('downloads the booking as an iCalendar file named after the event code', async () => {
    const event = await insertEvent({ code: 'JAZZ-1', name: 'Jazz Evening' });
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 20 });

    const res = await download(alice, booking.id);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename="tickethive-JAZZ-1.ics"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain('SUMMARY:Jazz Evening');
    expect(res.text).toContain(`UID:${booking.id}@tickethive`);
  });

  it("hides other people's bookings with 403", async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 20 });

    const res = await download(bob, booking.id);

    expect(res.status).toBe(403);
  });

  it('returns 404 for an unknown booking and 401 without a token', async () => {
    const event = await insertEvent();
    const booking = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 1, unitPrice: 20 });

    expect((await download(alice, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await download(null, booking.id)).status).toBe(401);
  });
});
