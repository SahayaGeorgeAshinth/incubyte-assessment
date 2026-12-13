import { BadRequestError } from '../../errors/HttpError';
import { z } from 'zod';

/** Upper bound per booking, to stop a single user buying out an event in one request. */
export const MAX_TICKETS_PER_BOOKING = 10;

/** Total confirmed tickets one person may hold for one event, across all their bookings (anti-scalping). */
export const MAX_TICKETS_PER_USER_PER_EVENT = 10;

export const bookTicketsSchema = z.object({
  tickets: z
    .number({ error: 'Tickets must be a number' })
    .int('Tickets must be a whole number')
    .min(1, 'Tickets must be at least 1')
    .max(MAX_TICKETS_PER_BOOKING, `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets at a time`),
  /** Optional; any casing, surrounding spaces ignored. A blank code means none. */
  promoCode: z
    .string({ error: 'Promo code must be text' })
    .max(64, 'Promo code is too long')
    .transform((v) => v.trim().toUpperCase() || undefined)
    .nullish()
    .transform((v) => v ?? undefined),
});

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_.:-]{1,100}$/;

/**
 * Validates the optional `Idempotency-Key` header: a client-generated id (a UUID
 * is ideal) for one booking attempt. Absent means "not idempotent".
 */
export function parseIdempotencyKey(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  if (!IDEMPOTENCY_KEY.test(header)) {
    throw new BadRequestError('Idempotency-Key must be 1-100 letters, digits, "-", "_", "." or ":"');
  }
  return header;
}
