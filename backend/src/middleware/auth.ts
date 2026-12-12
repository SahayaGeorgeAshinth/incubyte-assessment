import { PrismaClient, Role } from '@prisma/client';
import { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/HttpError';
import { TokenService } from '../modules/auth/token.service';
import { PublicUser, toPublicUser } from '../modules/auth/auth.service';
import { asyncHandler } from '../utils/asyncHandler';

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by `authenticate` for every protected route. */
    user?: PublicUser;
  }
}

/**
 * Verifies the bearer token and loads the user fresh from the database, so a
 * deleted user or a changed role takes effect immediately.
 */
export const authenticate = (db: PrismaClient, tokens: TokenService): RequestHandler =>
  asyncHandler(async (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedError();
    }
    const payload = tokens.verify(token);
    const user = await db.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    req.user = toPublicUser(user);
    next();
  });

/** Allows the request through only if the authenticated user has one of the roles. */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError('Admin access required'));
      return;
    }
    next();
  };

/** Returns the authenticated user; only call after `authenticate`. */
export function currentUser(req: { user?: PublicUser }): PublicUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
