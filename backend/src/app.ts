import cors from 'cors';
import express, { Express } from 'express';
import { PrismaClient } from '@prisma/client';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './docs/openapi';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { adminRouter } from './modules/admin/admin.routes';
import { StatsService } from './modules/admin/stats.service';
import { authenticate, requireRole } from './middleware/auth';
import { staticSite } from './middleware/staticSite';
import { RateLimitConfig, rateLimiter, securityHeaders } from './middleware/security';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { BcryptPasswordHasher, PasswordHasher } from './modules/auth/password';
import { TokenService } from './modules/auth/token.service';
import { bookingRouter, eventBookingRouter } from './modules/bookings/booking.routes';
import { BookingService } from './modules/bookings/booking.service';
import { eventRouter } from './modules/events/event.routes';
import { EventService } from './modules/events/event.service';

export interface AppDependencies {
  db: PrismaClient;
  hasher: PasswordHasher;
  tokens: TokenService;
  rateLimits: RateLimitConfig;
  /** Directory of a built SPA to serve alongside the API; omit to serve the API only. */
  staticDir?: string;
}

/**
 * Builds the Express application. Dependencies are injected (with production
 * defaults) so the composition is explicit and easy to replace in tests.
 */
export function createApp(overrides: Partial<AppDependencies> = {}): Express {
  const deps: AppDependencies = {
    db: prisma,
    hasher: new BcryptPasswordHasher(),
    tokens: new TokenService(),
    rateLimits: env.rateLimits,
    staticDir: env.staticDir,
    ...overrides,
  };
  const requireAuth = authenticate(deps.db, deps.tokens);
  const adminOnly = requireRole('ADMIN');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.use(securityHeaders());
  app.use(cors({ origin: env.corsOrigins }));
  app.use('/api', rateLimiter(deps.rateLimits.api));
  const authLimiter = rateLimiter(deps.rateLimits.auth);
  app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, { customSiteTitle: 'Event Ticket Booking API' }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', authRouter(new AuthService(deps.db, deps.hasher, deps.tokens), requireAuth));
  const bookings = new BookingService(deps.db);
  app.use(
    '/api/events',
    requireAuth,
    eventBookingRouter(bookings),
    eventRouter(new EventService(deps.db), adminOnly),
  );
  app.use('/api/bookings', requireAuth, bookingRouter(bookings));
  app.use('/api/admin', requireAuth, adminOnly, adminRouter(new StatsService(deps.db)));

  if (deps.staticDir) {
    app.use(staticSite(deps.staticDir));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
