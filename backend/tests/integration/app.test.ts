import request from 'supertest';
import { createApp } from '../../src/app';

describe('app basics', () => {
  const app = createApp();

  it('GET /api/health reports the service is up', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('tags every API response with a request ID the browser can read', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');

    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers['access-control-expose-headers']).toMatch(/X-Request-Id/i);
  });

  describe('GET /api/version', () => {
    const original = process.env.RENDER_GIT_COMMIT;
    afterEach(() => {
      if (original === undefined) delete process.env.RENDER_GIT_COMMIT;
      else process.env.RENDER_GIT_COMMIT = original;
    });

    it('reports the deployed commit so a deploy can be confirmed', async () => {
      process.env.RENDER_GIT_COMMIT = '0ad3c6eb2e36f87b489d3d40c3165350761cab88';

      const res = await request(createApp()).get('/api/version');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ commit: '0ad3c6eb2e36f87b489d3d40c3165350761cab88' });
    });

    it('reports a null commit when the host does not provide one', async () => {
      delete process.env.RENDER_GIT_COMMIT;

      const res = await request(createApp()).get('/api/version');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ commit: null });
    });

    it('needs no sign-in', async () => {
      expect((await request(app).get('/api/version')).status).toBe(200);
    });
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Route GET /api/does-not-exist not found' });
  });

  it('returns 400 with a clear error for malformed JSON bodies', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed JSON body' });
  });

  it('allows the configured frontend origin via CORS', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});
