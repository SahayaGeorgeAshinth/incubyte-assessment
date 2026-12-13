import { EventCategory } from '@prisma/client';
import { z } from 'zod';

export const MAX_PRICE = 1_000_000;
export const MAX_SEATS_PER_REQUEST = 100_000;
export const MAX_SEATS = 1_000_000;
const CATEGORIES = Object.values(EventCategory) as [EventCategory, ...EventCategory[]];

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** True when "YYYY-MM-DD" names a real day; Date.parse would roll 30 February over to March. */
const isRealCalendarDay = (value: string) => {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return true;
  const [year, month, day] = match.slice(1).map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth;
};

/** A parseable date whose calendar day really exists. */
export const isValidDate = (value: string) => !Number.isNaN(Date.parse(value)) && isRealCalendarDay(value);
const hasAtMostTwoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

/** Accepts any casing ("concert", "Concert") and normalises to the enum value. */
export const categorySchema = z
  .string({ error: 'Category is required' })
  .trim()
  .toUpperCase()
  .pipe(z.enum(CATEGORIES, { error: `Category must be one of ${CATEGORIES.join(', ')}` }));

const futureDateTime = z
  .string({ error: 'Date and time is required' })
  .refine(isValidDate, 'Date and time must be a valid ISO 8601 date')
  .transform((value) => new Date(value))
  .refine((date) => date.getTime() > Date.now(), 'Date and time must be in the future');

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

export const createEventSchema = z.object({
  code: z
    .string({ error: 'Code is required' })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3-20 characters of letters, digits or hyphens'),
  name: text('Name', 200),
  venue: text('Venue', 200),
  category: categorySchema,
  dateTime: futureDateTime,
  price: z
    .number({ error: 'Price must be a number' })
    .min(0, 'Price cannot be negative')
    .max(MAX_PRICE, `Price cannot exceed ${MAX_PRICE}`)
    .refine(hasAtMostTwoDecimals, 'Price can have at most 2 decimal places'),
  seatsAvailable: z
    .number({ error: 'Seats available must be a number' })
    .int('Seats available must be a whole number')
    .min(0, 'Seats available cannot be negative')
    .max(MAX_SEATS, `Seats available cannot exceed ${MAX_SEATS}`),
});

export const updateEventSchema = createEventSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

export const addSeatsSchema = z.object({
  seats: z
    .number({ error: 'Seats must be a number' })
    .int('Seats must be a whole number')
    .min(1, 'Seats must be at least 1')
    .max(MAX_SEATS_PER_REQUEST, `Seats cannot exceed ${MAX_SEATS_PER_REQUEST} per request`),
});

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const queryDate = z.string().trim().refine(isValidDate, 'Must be a valid date');
const queryPrice = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, 'Must be a non-negative number with at most 2 decimals')
  .transform(Number);
const queryText = z.string().trim().max(200).optional();

/** Search forms send untouched fields as empty strings; treat those as "no filter". */
const dropBlankValues = (query: unknown) =>
  Object.fromEntries(
    Object.entries((query ?? {}) as Record<string, unknown>).filter(
      ([, value]) => !(typeof value === 'string' && value.trim() === ''),
    ),
  );

export const searchEventsSchema = z.preprocess(
  dropBlankValues,
  z
    .object({
      name: queryText,
      venue: queryText,
      category: categorySchema.optional(),
      from: queryDate.transform((value) => new Date(value)).optional(),
      // A date-only upper bound ("2027-01-31") includes the whole of that day.
      to: queryDate
        .transform((value) => (DATE_ONLY.test(value) ? new Date(`${value}T23:59:59.999Z`) : new Date(value)))
        .optional(),
      minPrice: queryPrice.optional(),
      maxPrice: queryPrice.optional(),
      includePast: z
        .enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional(),
    })
    .refine((q) => !q.from || !q.to || q.from <= q.to, {
      message: '"from" must not be after "to"',
      path: ['from'],
    })
    .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
      message: '"minPrice" must not be greater than "maxPrice"',
      path: ['minPrice'],
    }),
);

export const cancelEventSchema = z.object({
  reason: z
    .string({ error: 'Reason must be text' })
    .trim()
    .max(500, 'Reason must be at most 500 characters')
    .optional()
    // Line breaks and tabs become single spaces, so the reason reads cleanly in notices and logs.
    .transform((value) => value?.replace(/\s+/g, ' ').trim() || null),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsSchema>;
