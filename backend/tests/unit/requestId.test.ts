import express from 'express';
import request from 'supertest';
import { requestId } from '../../src/middleware/requestId';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const app = () => {
  const a = express();
  a.use(requestId());
  a.get('/id', (_req, res) => {
    res.json({ seen: res.locals.requestId });
  });
  return a;
};

describe('requestId middleware', () => {
  it('gives every response a fresh request ID when the client sends none', async () => {
    const first = await request(app()).get('/id');
    const second = await request(app()).get('/id');

    expect(first.headers['x-request-id']).toMatch(UUID);
    expect(second.headers['x-request-id']).toMatch(UUID);
    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });

  it('makes the ID available to later handlers', async () => {
    const res = await request(app()).get('/id');

    expect(res.body.seen).toBe(res.headers['x-request-id']);
  });

  it('keeps a safe ID sent by a proxy or client so logs can be joined up', async () => {
    const res = await request(app()).get('/id').set('X-Request-Id', 'edge-1a2B.3_c');

    expect(res.headers['x-request-id']).toBe('edge-1a2B.3_c');
    expect(res.body.seen).toBe('edge-1a2B.3_c');
  });

  it.each([
    ['too long', 'a'.repeat(65)],
    ['markup', '<script>alert(1)</script>'],
    ['spaces', 'two words'],
    ['empty', ''],
  ])('replaces an unsafe incoming ID (%s) with a fresh one', async (_label, incoming) => {
    const res = await request(app()).get('/id').set('X-Request-Id', incoming);

    expect(res.headers['x-request-id']).toMatch(UUID);
  });
});
