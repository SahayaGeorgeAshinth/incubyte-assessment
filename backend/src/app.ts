import cors from 'cors';
import express, { Express } from 'express';
import { PrismaClient } from '@prisma/client';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './docs/openapi';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { adminRouter } from './modules/admin/admin.routes';
import { StatsService } from './modules/admin/stats.service';
import { AttendeesService } from './modules/admin/attendees.service';
import { CheckInService } from './modules/admin/checkIn.service';
import { authenticate, requireRole } from './middleware/auth';
import { staticSite } from './middleware/staticSite';
import { RateLimitConfig, rateLimiter, securityHeaders } from './middleware/security';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { REQUEST_ID_HEADER, requestId } from './middleware/requestId';
import { authRouter } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { BcryptPasswordHasher, PasswordHasher } from './modules/auth/password';
import { TokenService } from './modules/auth/token.service';
import { PasswordResetNotifier } from './modules/auth/passwordReset.notifier';
import { PasswordResetService } from './modules/auth/passwordReset.service';
import { bookingRouter, eventBookingRouter } from './modules/bookings/booking.routes';
import { BookingService } from './modules/bookings/booking.service';
import { eventRouter } from './modules/events/event.routes';
import { EventService } from './modules/events/event.service';
import { EmailSender, notifiersFromConfig } from './modules/notifications/email';
import { emailCheckRouter } from './modules/notifications/emailCheck.routes';
import { Notifier } from './modules/notifications/notifier';
import { eventWaitlistRouter, waitlistRouter } from './modules/waitlist/waitlist.routes';
import { WaitlistService } from './modules/waitlist/waitlist.service';
import { eventPromoRouter, promoAdminRouter } from './modules/promo/promo.routes';
import { PromoCodeService } from './modules/promo/promo.service';

export interface AppDependencies {
  db: PrismaClient;
  hasher: PasswordHasher;
  tokens: TokenService;
  rateLimits: RateLimitConfig;
  /** Delivers password reset links: emailed when Brevo is configured, otherwise logged. */
  resetNotifier: PasswordResetNotifier;
  /** Tells guests about cancelled events and freed seats: emailed when Brevo is configured, otherwise logged. */
  notifier: Notifier;
  /** Sends email when Brevo is configured; lets admins check delivery. Undefined when email isn't set up. */
  emailSender?: EmailSender;
  /** Public website URL that reset links point to. */
  appUrl: string;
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
    ...notifiersFromConfig(env.email),
    appUrl: env.appUrl,
    staticDir: env.staticDir,
    ...overrides,
  };
  const requireAuth = authenticate(deps.db, deps.tokens);
  const adminOnly = requireRole('ADMIN');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.use(requestId());
  app.use(securityHeaders());
  app.use(cors({ origin: env.corsOrigins, exposedHeaders: [REQUEST_ID_HEADER] }));
  app.use('/api', rateLimiter(deps.rateLimits.api));
  const authLimiter = rateLimiter(deps.rateLimits.auth);
  app.use(
    [
      '/api/auth/login',
      '/api/auth/register',
      '/api/auth/forgot-password',
      '/api/auth/reset-password',
      '/api/auth/change-password',
    ],
    authLimiter,
  );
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
  // Lets the deploy job confirm the live site runs the commit it just shipped.
  app.get('/api/version', (_req, res) => {
    res.json({ commit: process.env.RENDER_GIT_COMMIT || null });
  });
  const resets = new PasswordResetService(deps.db, deps.hasher, deps.resetNotifier, deps.appUrl);
  app.use('/api/auth', authRouter(new AuthService(deps.db, deps.hasher, deps.tokens), resets, requireAuth));
  const waitlist = new WaitlistService(deps.db, deps.notifier);
  const promos = new PromoCodeService(deps.db);
  const bookings = new BookingService(deps.db, waitlist, promos);
  app.use(
    '/api/events',
    requireAuth,
    eventBookingRouter(bookings),
    eventWaitlistRouter(waitlist),
    eventPromoRouter(promos),
    eventRouter(new EventService(deps.db, deps.notifier, waitlist), adminOnly),
  );
  app.use('/api/bookings', requireAuth, bookingRouter(bookings));
  app.use('/api/waitlist', requireAuth, waitlistRouter(waitlist));
  app.use('/api/admin/promo-codes', requireAuth, adminOnly, promoAdminRouter(promos));
  app.use('/api/admin/email-check', requireAuth, adminOnly, emailCheckRouter(deps.emailSender));
  app.use(
    '/api/admin',
    requireAuth,
    adminOnly,
    adminRouter(new StatsService(deps.db), new AttendeesService(deps.db), new CheckInService(deps.db)),
  );

  if (deps.staticDir) {
    app.use(staticSite(deps.staticDir));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
