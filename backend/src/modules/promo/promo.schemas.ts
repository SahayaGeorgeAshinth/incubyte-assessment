import { z } from 'zod';
import { MAX_TICKETS_PER_BOOKING } from '../bookings/booking.schemas';
import { isValidDate } from '../events/event.schemas';

const CODE = /^[A-Z0-9_-]{3,32}$/;
const CODE_MESSAGE = 'Code must be 3-32 letters, digits, "-" or "_"';

/** Codes are stored in capitals, so customers can type them in any case. */
export const normaliseCode = (raw: string): string => raw.trim().toUpperCase();

export const createPromoCodeSchema = z.object({
  code: z.string({ error: 'Code is required' }).trim().toUpperCase().regex(CODE, CODE_MESSAGE),
  percentOff: z
    .number({ error: 'Discount must be a number' })
    .int('Discount must be a whole percentage')
    .min(1, 'Discount must be between 1% and 100%')
    .max(100, 'Discount must be between 1% and 100%'),
  eventId: z.uuid('Event id must be a UUID').nullish(),
  maxUses: z
    .number({ error: 'Uses must be a number' })
    .int('Uses must be a whole number')
    .min(1, 'Uses must be at least 1')
    .max(1_000_000, 'Uses must be at most 1,000,000')
    .nullish(),
  expiresAt: z
    .string({ error: 'Expiry must be a date' })
    .refine(isValidDate, 'Expiry must be a valid ISO 8601 date')
    .transform((v) => new Date(v))
    .refine((d) => d.getTime() > Date.now(), 'Expiry must be in the future')
    .nullish(),
});
export type CreatePromoCodeInput = z.infer<typeof createPromoCodeSchema>;

/** A code typed at checkout; anything not code-shaped simply won't match. */
export const promoCodeField = z
  .string({ error: 'Promo code must be text' })
  .max(64, 'Promo code is too long')
  .transform((v) => normaliseCode(v) || undefined);

export const promoCheckSchema = z.object({
  code: promoCodeField.refine((v) => v !== undefined, 'Promo code is required'),
  tickets: z
    .number({ error: 'Tickets must be a number' })
    .int('Tickets must be a whole number')
    .min(1, 'Tickets must be at least 1')
    .max(MAX_TICKETS_PER_BOOKING, `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets at a time`),
});
