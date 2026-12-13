import express from 'express';
import request from 'supertest';
import { createErrorHandler, errorHandler } from '../../src/middleware/errorHandler';
import { requestId } from '../../src/middleware/requestId';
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

  describe('with request IDs', () => {
    const tracedApp = (err: unknown, log = jest.fn()) => {
      const app = express();
      app.use(requestId());
      app.all('/boom', () => {
        throw err;
      });
      app.use(createErrorHandler({ log }));
      return { app, log };
    };

    it('tells the user the request ID on an unexpected error so support can find it', async () => {
      const { app } = tracedApp(new Error('db password is hunter2'));

      const res = await request(app).get('/boom').set('X-Request-Id', 'trace-42');

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: 'Internal server error', requestId: 'trace-42' });
    });

    it('logs the unexpected error once, with the request ID, method and path', async () => {
      const err = new Error('db down');
      const { app, log } = tracedApp(err);

      await request(app).post('/boom?x=1').set('X-Request-Id', 'trace-43');

      expect(log).toHaveBeenCalledTimes(1);
      expect(log).toHaveBeenCalledWith({ requestId: 'trace-43', method: 'POST', path: '/boom', error: err });
    });

    it('does not log expected HTTP errors', async () => {
      const { app, log } = tracedApp(new ConflictError('Nope'));

      const res = await request(app).get('/boom');

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: 'Nope' });
      expect(log).not.toHaveBeenCalled();
    });
  });
});
