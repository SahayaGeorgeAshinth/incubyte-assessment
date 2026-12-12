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
  get corsOrigins(): string[] {
    return (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  },
};
