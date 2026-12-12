import { PublicUser } from '../modules/auth/auth.service';

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by the `authenticate` middleware on every protected route. */
    user?: PublicUser;
  }
}
