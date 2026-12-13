import { config as loadDotenv } from 'dotenv';

loadDotenv({ quiet: true });

/** Reads a required environment variable or fails fast at startup. */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

/**
 * Central, typed access to configuration. Values are read lazily so tests can
 * point the app at a different database or secret before the first use.
 */
export const env = {
  get port(): number {
    return Number(process.env.PORT ?? 4000);
  },
  get jwtSecret(): string {
    const secret = required('JWT_SECRET');
    if (secret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters long');
    }
    return secret;
  },
  get jwtExpiresIn(): string {
    return process.env.JWT_EXPIRES_IN ?? '1h';
  },
  get rateLimits(): { auth: { limit: number; windowMs: number }; api: { limit: number; windowMs: number } } {
    return {
      auth: {
        limit: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 20),
        windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000),
      },
      api: {
        limit: Number(process.env.API_RATE_LIMIT_MAX ?? 300),
        windowMs: Number(process.env.API_RATE_LIMIT_WINDOW_MS ?? 60 * 1000),
      },
    };
  },
  /** Number of reverse-proxy hops to trust for the client IP (e.g. 1 behind a load balancer). */
  get trustProxy(): number {
    return Number(process.env.TRUST_PROXY ?? 0);
  },
  /** Built website to serve from the API (single-service deploys), e.g. ../frontend/dist. */
  get staticDir(): string | undefined {
    return process.env.STATIC_DIR || undefined;
  },
  /** Public URL of the website, used to build links such as password resets. Render sets RENDER_EXTERNAL_URL. */
  get appUrl(): string {
    return (
      process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || this.corsOrigins[0] || 'http://localhost:5173'
    );
  },
  /** Emails whose password cannot be changed, e.g. a demo login published in the README. */
  get protectedAccounts(): string[] {
    return (process.env.PROTECTED_ACCOUNTS ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
  },
  /**
   * Brevo email settings. Without them notices and reset links go to the server log.
   * Half a configuration is a mistake, so it stops the server instead of quietly logging.
   */
  get email(): { apiKey: string; fromEmail: string; fromName: string } | undefined {
    const apiKey = process.env.BREVO_API_KEY?.trim();
    const fromEmail = process.env.EMAIL_FROM?.trim();
    if (!apiKey && !fromEmail) return undefined;
    if (!apiKey || !fromEmail) throw new Error('BREVO_API_KEY and EMAIL_FROM must be set together');
    return { apiKey, fromEmail, fromName: process.env.EMAIL_FROM_NAME?.trim() || 'TicketHive' };
  },
  get corsOrigins(): string[] {
    return (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  },
};
