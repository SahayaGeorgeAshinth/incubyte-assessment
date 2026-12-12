import { Request } from 'express';
import { requireRole } from '../../src/middleware/auth';
import { ForbiddenError, UnauthorizedError } from '../../src/errors/HttpError';

const run = (user?: Request['user']) => {
  const next = jest.fn();
  requireRole('ADMIN')({ user } as Request, {} as never, next);
  return next.mock.calls[0][0];
};

describe('requireRole', () => {
  it('lets an admin through', () => {
    expect(run({ id: '1', name: 'A', email: 'a@x.co', role: 'ADMIN' })).toBeUndefined();
  });

  it('forbids a regular user', () => {
    expect(run({ id: '1', name: 'A', email: 'a@x.co', role: 'USER' })).toBeInstanceOf(ForbiddenError);
  });

  it('rejects an unauthenticated request', () => {
    expect(run(undefined)).toBeInstanceOf(UnauthorizedError);
  });
});
