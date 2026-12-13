import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';
import { daysFromNow, eventPayload, insertEvent } from '../helpers/events';

const app = createApp();
let admin: TestUser;
let user: TestUser;

beforeEach(async () => {
  await resetDb();
  admin = await createAdmin(app);
  user = await registerUser(app);
});
afterAll(() => testDb.$disconnect());

const createEvent = (overrides: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/events')
    .set(...bearer(admin.token))
    .send(eventPayload(overrides));

describe('access control', () => {
  it('requires a token to list events', async () => {
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(401);
  });

  it('forbids regular users from creating events', async () => {
    const res = await request(app)
      .post('/api/events')
      .set(...bearer(user.token))
      .send(eventPayload());

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Admin access required');
  });

  it('forbids regular users from updating, deleting or adding seats', async () => {
    const event = await insertEvent();

    const put = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(user.token))
      .send({ name: 'Hacked' });
    const del = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(...bearer(user.token));
    const seats = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(user.token))
      .send({ seats: 5 });

    expect([put.status, del.status, seats.status]).toEqual([403, 403, 403]);
    const unchanged = await testDb.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(unchanged.name).toBe(event.name);
    expect(unchanged.seatsAvailable).toBe(event.seatsAvailable);
  });
});

describe('role changes', () => {
  it('takes effect immediately: a demoted admin loses access even with an old token', async () => {
    await testDb.user.update({ where: { id: admin.id }, data: { role: 'USER' } });

    const res = await request(app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send(eventPayload());

    expect(res.status).toBe(403);
  });
});

describe('POST /api/events', () => {
  it('creates an event and returns it with numeric price and normalised code and category', async () => {
    const dateTime = daysFromNow(10);
    const res = await createEvent({ code: '  rock-2027 ', category: 'concert', dateTime, price: 75.5 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      code: 'ROCK-2027',
      name: expect.any(String),
      venue: 'Main Hall',
      category: 'CONCERT',
      dateTime,
      price: 75.5,
      seatsAvailable: 100,
      cancelledAt: null,
      cancellationReason: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('rejects a duplicate event code with a clear 409', async () => {
    await createEvent({ code: 'DUP-1' });

    const res = await createEvent({ code: 'DUP-1' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Event code "DUP-1" already exists');
    expect(await testDb.event.count()).toBe(1);
  });

  it('treats event codes as case-insensitive when checking uniqueness', async () => {
    await createEvent({ code: 'JAZZ-NIGHT' });

    const res = await createEvent({ code: 'jazz-night' });

    expect(res.status).toBe(409);
  });

  it.each([
    ['missing code', { code: undefined }, 'code'],
    ['code with spaces inside', { code: 'BAD CODE' }, 'code'],
    ['code too short', { code: 'AB' }, 'code'],
    ['code too long', { code: 'A'.repeat(21) }, 'code'],
    ['missing name', { name: undefined }, 'name'],
    ['blank venue', { venue: '  ' }, 'venue'],
    ['unknown category', { category: 'circus' }, 'category'],
    ['invalid date', { dateTime: 'next friday' }, 'dateTime'],
    ['date in the past', { dateTime: daysFromNow(-1) }, 'dateTime'],
    ['negative price', { price: -1 }, 'price'],
    ['price with more than 2 decimals', { price: 10.999 }, 'price'],
    ['price as a string', { price: '10' }, 'price'],
    ['fractional seats', { seatsAvailable: 10.5 }, 'seatsAvailable'],
    ['negative seats', { seatsAvailable: -5 }, 'seatsAvailable'],
    ['a day that does not exist (30 February)', { dateTime: '2030-02-30T10:00:00Z' }, 'dateTime'],
    ['a day that does not exist (31 April)', { dateTime: '2030-04-31T18:30:00.000+05:30' }, 'dateTime'],
  ])('rejects %s with 400', async (_label, overrides, field) => {
    const res = await createEvent(overrides);

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: field })]));
    expect(await testDb.event.count()).toBe(0);
  });

  it('allows a free event (price 0) and an event with 0 seats', async () => {
    const res = await createEvent({ price: 0, seatsAvailable: 0 });

    expect(res.status).toBe(201);
    expect(res.body.price).toBe(0);
    expect(res.body.seatsAvailable).toBe(0);
  });
});

describe('GET /api/events', () => {
  it('lists only upcoming events, soonest first', async () => {
    const later = await insertEvent({ name: 'Later', dateTime: new Date(daysFromNow(20)) });
    const sooner = await insertEvent({ name: 'Sooner', dateTime: new Date(daysFromNow(2)) });
    await insertEvent({ name: 'Past', dateTime: new Date(daysFromNow(-2)) });

    const res = await request(app)
      .get('/api/events')
      .set(...bearer(user.token));

    expect(res.status).toBe(200);
    expect(res.body.map((e: { id: string }) => e.id)).toEqual([sooner.id, later.id]);
  });

  it('returns an empty list when there are no upcoming events', async () => {
    const res = await request(app)
      .get('/api/events')
      .set(...bearer(user.token));

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe('GET /api/events/:id', () => {
  it('returns a single event', async () => {
    const event = await insertEvent();

    const res = await request(app)
      .get(`/api/events/${event.id}`)
      .set(...bearer(user.token));

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(event.id);
  });

  it.each(['00000000-0000-0000-0000-000000000000', 'not-a-uuid'])(
    'returns 404 for unknown id %s',
    async (id) => {
      const res = await request(app)
        .get(`/api/events/${id}`)
        .set(...bearer(user.token));

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Event not found');
    },
  );
});

describe('PUT /api/events/:id', () => {
  it('updates only the provided fields', async () => {
    const event = await insertEvent({ name: 'Old name', venue: 'Old venue' });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ name: 'New name', price: 99 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'New name', venue: 'Old venue', price: 99 });
  });

  it("allows keeping the event's own code", async () => {
    const event = await insertEvent({ code: 'KEEP-ME' });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ code: 'keep-me' });

    expect(res.status).toBe(200);
  });

  it('rejects changing the code to one another event uses', async () => {
    await insertEvent({ code: 'TAKEN' });
    const event = await insertEvent({ code: 'MINE' });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ code: 'taken' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Event code "TAKEN" already exists');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).code).toBe('MINE');
  });

  it('rejects an empty update', async () => {
    const event = await insertEvent();

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('rejects moving an event into the past', async () => {
    const event = await insertEvent();

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ dateTime: daysFromNow(-3) });

    expect(res.status).toBe(400);
  });

  it.each([
    ['its seats', { seatsAvailable: 500 }],
    ['its price', { price: 1 }],
    ['its date, moving it back into the future', { dateTime: daysFromNow(2) }],
  ])('refuses to change %s once the event has started, and changes nothing', async (_label, change) => {
    const started = new Date(Date.now() - 60_000);
    const event = await insertEvent({ seatsAvailable: 10, price: 25, dateTime: started });

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send(change);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Cannot edit an event that has already started');
    const saved = await testDb.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(saved).toMatchObject({ seatsAvailable: 10, dateTime: started });
    expect(Number(saved.price)).toBe(25);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await request(app)
      .put('/api/events/00000000-0000-0000-0000-000000000000')
      .set(...bearer(admin.token))
      .send({ name: 'x' });

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/events/:id', () => {
  it('deletes the event', async () => {
    const event = await insertEvent();

    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(...bearer(admin.token));

    expect(res.status).toBe(204);
    expect(await testDb.event.findUnique({ where: { id: event.id } })).toBeNull();
  });

  it('returns 404 for an unknown event', async () => {
    const res = await request(app)
      .delete('/api/events/00000000-0000-0000-0000-000000000000')
      .set(...bearer(admin.token));

    expect(res.status).toBe(404);
  });
});

describe('POST /api/events/:id/add-seats', () => {
  it('increases seats available by the given amount', async () => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.seatsAvailable).toBe(60);
  });

  it.each([
    ['zero', 0],
    ['negative', -5],
    ['fractional', 2.5],
    ['a string', '5'],
    ['too large', 100001],
    ['missing', undefined],
  ])('rejects %s seats with 400 and leaves seats unchanged', async (_label, seats) => {
    const event = await insertEvent({ seatsAvailable: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats });

    expect(res.status).toBe(400);
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(10);
  });

  it('refuses to push an event past 1,000,000 seats with 409 and leaves seats unchanged', async () => {
    const event = await insertEvent({ seatsAvailable: 950_000 });

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats: 60_000 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('An event can have at most 1000000 seats available; it has 950000');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(950_000);
  });

  it('allows reaching exactly 1,000,000 seats', async () => {
    const event = await insertEvent({ seatsAvailable: 900_000 });

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats: 100_000 });

    expect(res.status).toBe(200);
    expect(res.body.seatsAvailable).toBe(1_000_000);
  });

  it('refuses to add seats to an event that has already started', async () => {
    const event = await insertEvent({ seatsAvailable: 10, dateTime: new Date(Date.now() - 60_000) });

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(...bearer(admin.token))
      .send({ seats: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Cannot add seats to an event that has already started');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(10);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/add-seats')
      .set(...bearer(admin.token))
      .send({ seats: 5 });

    expect(res.status).toBe(404);
  });
});

describe('GET /api/events/search', () => {
  let rock: { id: string };
  let jazz: { id: string };
  let football: { id: string };

  beforeEach(async () => {
    rock = await insertEvent({
      name: 'Rock Festival',
      venue: 'Wembley Stadium',
      category: 'CONCERT',
      price: 80,
      dateTime: new Date('2099-06-10T18:00:00Z'),
    });
    jazz = await insertEvent({
      name: 'Jazz Evening',
      venue: 'Blue Note Club',
      category: 'CONCERT',
      price: 35,
      dateTime: new Date('2099-07-01T20:00:00Z'),
    });
    football = await insertEvent({
      name: 'Cup Final',
      venue: 'Wembley Stadium',
      category: 'SPORTS',
      price: 120,
      dateTime: new Date('2099-08-15T15:00:00Z'),
    });
    await insertEvent({
      name: 'Old Rock Show',
      venue: 'Wembley Stadium',
      category: 'CONCERT',
      price: 50,
      dateTime: new Date(daysFromNow(-5)),
    });
  });

  const search = (query: Record<string, string>) =>
    request(app)
      .get('/api/events/search')
      .query(query)
      .set(...bearer(user.token));
  const ids = (res: request.Response) => res.body.map((e: { id: string }) => e.id);

  it('matches name case-insensitively and partially, upcoming only', async () => {
    const res = await search({ name: 'rOcK' });

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([rock.id]);
  });

  it('filters by venue', async () => {
    expect(ids(await search({ venue: 'wembley' }))).toEqual([rock.id, football.id]);
  });

  it('filters by category case-insensitively', async () => {
    expect(ids(await search({ category: 'sports' }))).toEqual([football.id]);
  });

  it('filters by an inclusive date range', async () => {
    expect(ids(await search({ from: '2099-06-10T18:00:00Z', to: '2099-07-01T20:00:00Z' }))).toEqual([
      rock.id,
      jazz.id,
    ]);
  });

  it('treats a date-only "to" as the end of that day', async () => {
    expect(ids(await search({ from: '2099-07-01', to: '2099-07-01' }))).toEqual([jazz.id]);
  });

  it('filters by an inclusive price range', async () => {
    expect(ids(await search({ minPrice: '35', maxPrice: '80' }))).toEqual([rock.id, jazz.id]);
  });

  it('combines filters', async () => {
    expect(ids(await search({ venue: 'Wembley', category: 'CONCERT', maxPrice: '100' }))).toEqual([rock.id]);
  });

  it('includes past events when includePast=true', async () => {
    const res = await search({ name: 'rock', includePast: 'true' });
    expect(res.body).toHaveLength(2);
  });

  it('returns all upcoming events when no filters are given', async () => {
    expect(ids(await search({}))).toEqual([rock.id, jazz.id, football.id]);
  });

  it('returns an empty list when nothing matches', async () => {
    const res = await search({ name: 'opera' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it.each([
    ['from', '2030-02-30'],
    ['to', '2030-04-31'],
  ])('rejects a "%s" date that does not exist on the calendar (%s) with 400', async (field, value) => {
    const res = await search({ [field]: value });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: field })]));
  });

  it('ignores empty filter values, as sent by an untouched search form', async () => {
    const res = await search({
      name: '',
      venue: ' ',
      category: '',
      from: '',
      to: '',
      minPrice: '',
      maxPrice: '',
    });

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([rock.id, jazz.id, football.id]);
  });

  it('treats SQL wildcard characters in text filters literally', async () => {
    const percent = await insertEvent({ name: '100% Comedy', dateTime: new Date('2099-09-01T19:00:00Z') });

    expect(ids(await search({ name: '%' }))).toEqual([percent.id]);
    expect(ids(await search({ venue: '_' }))).toEqual([]);
  });

  it.each([
    ['from after to', { from: '2099-08-01', to: '2099-07-01' }],
    ['minPrice above maxPrice', { minPrice: '100', maxPrice: '10' }],
    ['an invalid date', { from: 'yesterday' }],
    ['a non-numeric price', { minPrice: 'cheap' }],
    ['a negative price', { minPrice: '-1' }],
    ['an unknown category', { category: 'circus' }],
  ])('rejects %s with 400', async (_label, query) => {
    const res = await search(query);
    expect(res.status).toBe(400);
  });
});
