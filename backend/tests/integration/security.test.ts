import request from 'supertest';
import { createApp } from '../../src/app';

const login = (app: ReturnType<typeof createApp>) =>
  request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'WrongPass123' });

describe('security headers', () => {
  const app = createApp();

  it('sets hardened HTTP headers on every response', async () => {
    const res = await request(app).get('/api/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('rate limiting', () => {
  it('throttles repeated auth attempts with a JSON 429 and standard RateLimit headers', async () => {
    const app = createApp({
      rateLimits: { auth: { limit: 3, windowMs: 60_000 }, api: { limit: 1000, windowMs: 60_000 } },
    });

    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await login(app)).status);
    const blocked = await login(app);

    expect(statuses).toEqual([401, 401, 401]);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: 'Too many requests, please try again later' });
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.headers['ratelimit-policy'] ?? blocked.headers.ratelimit).toBeDefined();
  });

  it.each(['/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/change-password'])(
    'applies the auth limit to %s, so reset links and current passwords cannot be brute forced',
    async (path) => {
      const app = createApp({
        rateLimits: { auth: { limit: 2, windowMs: 60_000 }, api: { limit: 1000, windowMs: 60_000 } },
      });
      await request(app).post(path).send({});
      await request(app).post(path).send({});
      const blocked = await request(app).post(path).send({});
      expect(blocked.status).toBe(429);
    },
  );

  it('keeps the auth limit separate from the rest of the API', async () => {
    const app = createApp({
      rateLimits: { auth: { limit: 1, windowMs: 60_000 }, api: { limit: 1000, windowMs: 60_000 } },
    });

    await login(app);
    expect((await login(app)).status).toBe(429);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('applies a general limit to all API routes', async () => {
    const app = createApp({
      rateLimits: { auth: { limit: 1000, windowMs: 60_000 }, api: { limit: 2, windowMs: 60_000 } },
    });

    await request(app).get('/api/health');
    await request(app).get('/api/health');
    const blocked = await request(app).get('/api/health');

    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many requests/i);
  });

  it('does not share counters between separately created apps', async () => {
    const opts = {
      rateLimits: { auth: { limit: 1, windowMs: 60_000 }, api: { limit: 1000, windowMs: 60_000 } },
    };
    await login(createApp(opts));

    expect((await login(createApp(opts))).status).toBe(401);
  });
});
