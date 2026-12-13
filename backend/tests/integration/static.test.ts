import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { createApp } from '../../src/app';

/** A fake built SPA: an index.html shell plus one fingerprinted asset. */
const webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
fs.mkdirSync(path.join(webDir, 'assets'));
fs.writeFileSync(path.join(webDir, 'index.html'), '<!doctype html><div id="root"></div>');
fs.writeFileSync(path.join(webDir, 'assets', 'app-abc123.js'), 'console.log("hi")');
afterAll(() => fs.rmSync(webDir, { recursive: true, force: true }));

describe('serving the built website (single-service deploys)', () => {
  const app = createApp({ staticDir: webDir });

  it('serves index.html at the root', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('<div id="root">');
  });

  it('serves static assets with long-lived caching', async () => {
    const res = await request(app).get('/assets/app-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.headers['cache-control']).toContain('max-age=31536000');
  });

  it('falls back to index.html for client-side routes', async () => {
    const res = await request(app).get('/admin/stats');

    expect(res.status).toBe(200);
    expect(res.text).toContain('<div id="root">');
  });

  it('keeps JSON 404s for unknown API routes', async () => {
    const res = await request(app).get('/api/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Route GET /api/nope not found' });
  });

  it('still answers API requests', async () => {
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok' });
  });

  it('returns 404 for a missing asset instead of the HTML shell', async () => {
    expect((await request(app).get('/assets/missing.js')).status).toBe(404);
  });
});

describe('without a static directory', () => {
  it('does not serve anything outside /api', async () => {
    const res = await request(createApp()).get('/');

    expect(res.status).toBe(404);
  });
});
