import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { insertEvent } from '../helpers/events';
import { insertBooking } from '../helpers/bookings';

const app = createApp();
let admin: TestUser;
let alice: TestUser;
let bob: TestUser;

beforeEach(async () => {
  await resetDb();
  admin = await createAdmin(app);
  alice = await registerUser(app, { name: 'Alice Smith', email: 'alice@example.com' });
  bob = await registerUser(app, { name: '=HYPERLINK("http://x")', email: 'bob@example.com' });
});
afterAll(() => testDb.$disconnect());

const attendees = (user: TestUser | null, eventId: string, query = '') => {
  const req = request(app).get(`/api/admin/events/${eventId}/attendees${query}`);
  return user ? req.set(...bearer(user.token)) : req;
};

describe('GET /api/admin/events/:id/attendees', () => {
  it('lists confirmed bookings in booking order with the ticket total', async () => {
    const event = await insertEvent({ code: 'GIG-1', name: 'Gig' });
    const first = await insertBooking({ userId: alice.id, eventId: event.id, tickets: 2, unitPrice: 10 });
    await insertBooking({
      userId: bob.id,
      eventId: event.id,
      tickets: 5,
      unitPrice: 10,
      status: 'CANCELLED',
    });
    const third = await insertBooking({ userId: bob.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const res = await attendees(admin, event.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      event: { id: event.id, code: 'GIG-1', name: 'Gig', dateTime: event.dateTime.toISOString() },
      totalTickets: 3,
      checkedInTickets: 0,
      attendees: [
        {
          bookingId: first.id,
          name: 'Alice Smith',
          email: 'alice@example.com',
          tickets: 2,
          bookedAt: first.bookedAt.toISOString(),
          checkedInAt: null,
        },
        {
          bookingId: third.id,
          name: '=HYPERLINK("http://x")',
          email: 'bob@example.com',
          tickets: 1,
          bookedAt: third.bookedAt.toISOString(),
          checkedInAt: null,
        },
      ],
    });
  });

  it('returns an empty list for an event nobody has booked', async () => {
    const event = await insertEvent();

    const res = await attendees(admin, event.id);

    expect(res.body.totalTickets).toBe(0);
    expect(res.body.attendees).toEqual([]);
  });

  it('exports a CSV that is safe to open in a spreadsheet', async () => {
    const event = await insertEvent({ code: 'GIG-1' });
    await insertBooking({ userId: bob.id, eventId: event.id, tickets: 1, unitPrice: 10 });

    const res = await attendees(admin, event.id, '?format=csv');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename="attendees-GIG-1.csv"');
    const [header, row] = res.text.split('\r\n');
    expect(header).toBe('Booking ID,Name,Email,Tickets,Booked at,Checked in at');
    expect(row).toContain(`"'=HYPERLINK(""http://x"")"`);
  });

  it('rejects an unknown format with 400', async () => {
    const event = await insertEvent();

    expect((await attendees(admin, event.id, '?format=xml')).status).toBe(400);
  });

  it('returns 404 for an unknown event', async () => {
    expect((await attendees(admin, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  it('is for admins only', async () => {
    const event = await insertEvent();

    expect((await attendees(alice, event.id)).status).toBe(403);
    expect((await attendees(null, event.id)).status).toBe(401);
  });
});
