import { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';

export interface RateLimitRule {
  /** Maximum requests per client IP within the window. */
  limit: number;
  windowMs: number;
}

export interface RateLimitConfig {
  /** Credential endpoints (login/register): strict, to slow brute force and sign-up spam. */
  auth: RateLimitRule;
  /** Every /api route: generous, to blunt scraping and accidental request floods. */
  api: RateLimitRule;
}

/** Hardened HTTP response headers (CSP, HSTS, nosniff, frame protection, ...). */
export const securityHeaders = (): RequestHandler => helmet();

/** A per-IP limiter that answers with the API's usual JSON error shape. */
export const rateLimiter = ({ limit, windowMs }: RateLimitRule): RequestHandler =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).json({ error: 'Too many requests, please try again later' });
    },
  });
