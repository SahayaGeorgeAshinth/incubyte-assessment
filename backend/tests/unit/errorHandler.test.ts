import express from 'express';
import request from 'supertest';
import { errorHandler } from '../../src/middleware/errorHandler';
import { ConflictError } from '../../src/errors/HttpError';

const appThrowing = (err: unknown) => {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.all('/boom', () => {
    throw err;
  });
  app.use(errorHandler);
  return app;
};

describe('errorHandler', () => {
  it('maps HttpErrors to their status and message', async () => {
    const res = await request(appThrowing(new ConflictError('Nope'))).get('/boom');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Nope' });
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const res = await request(appThrowing(new Error('db password is hunter2'))).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
  });

  it('rejects oversized bodies with 413', async () => {
    const res = await request(appThrowing(new Error('unreachable')))
      .post('/boom')
      .send({ big: 'x'.repeat(5000) });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body too large' });
  });
});
