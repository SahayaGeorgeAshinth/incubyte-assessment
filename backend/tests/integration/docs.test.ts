import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('API documentation', () => {
  it('serves a valid OpenAPI 3 document at /api/openapi.json', async () => {
    const res = await request(app).get('/api/openapi.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\./);
    await expect(SwaggerParser.validate(structuredClone(res.body))).resolves.toBeDefined();
  });

  it('documents every public endpoint of the API', async () => {
    const { body } = await request(app).get('/api/openapi.json');
    const ops = Object.entries(body.paths as Record<string, Record<string, unknown>>).flatMap(
      ([path, item]) =>
        Object.keys(item)
          .filter((key) => ['get', 'post', 'put', 'patch', 'delete'].includes(key))
          .map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(ops.sort()).toEqual(
      [
        'GET /health',
        'GET /version',
        'POST /auth/register',
        'POST /auth/login',
        'POST /auth/forgot-password',
        'POST /auth/reset-password',
        'POST /auth/change-password',
        'GET /auth/me',
        'GET /events',
        'POST /events',
        'GET /events/search',
        'GET /events/{id}',
        'PUT /events/{id}',
        'DELETE /events/{id}',
        'POST /events/{id}/add-seats',
        'POST /events/{id}/book',
        'POST /events/{id}/cancel',
        'POST /events/{id}/promo-check',
        'GET /admin/promo-codes',
        'POST /admin/promo-codes',
        'POST /admin/promo-codes/{id}/deactivate',
        'POST /events/{id}/waitlist',
        'DELETE /events/{id}/waitlist',
        'GET /waitlist/me',
        'GET /bookings/me',
        'POST /bookings/{id}/cancel',
        'GET /bookings/{id}/calendar.ics',
        'GET /admin/stats',
        'GET /admin/events/{id}/attendees',
        'POST /admin/email-check',
        'POST /admin/events/{id}/check-in',
        'DELETE /admin/events/{id}/check-in/{bookingId}',
        'GET /admin/tickets/{bookingId}',
      ].sort(),
    );
  });

  it('serves interactive Swagger UI at /api/docs without needing a token', async () => {
    const res = await request(app).get('/api/docs/').redirects(1);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('swagger-ui');
  });
});
