import { z } from 'zod';

/** Upper bound per booking, to stop a single user buying out an event in one request. */
export const MAX_TICKETS_PER_BOOKING = 10;

export const bookTicketsSchema = z.object({
  tickets: z
    .number({ error: 'Tickets must be a number' })
    .int('Tickets must be a whole number')
    .min(1, 'Tickets must be at least 1')
    .max(MAX_TICKETS_PER_BOOKING, `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets at a time`),
});
