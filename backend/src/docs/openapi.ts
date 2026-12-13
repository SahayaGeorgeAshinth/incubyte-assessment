import { MAX_TICKETS_PER_BOOKING } from '../modules/bookings/booking.schemas';
import { MAX_PRICE, MAX_SEATS_PER_REQUEST } from '../modules/events/event.schemas';

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ 'application/json': { schema } });
const error = (description: string) => ({ description, content: json(ref('Error')) });
const idParam = (what: string) => ({
  name: 'id',
  in: 'path',
  required: true,
  description: `${what} id`,
  schema: { type: 'string', format: 'uuid' },
});

const R = {
  400: error('Validation failed'),
  401: error('Missing, invalid or expired token'),
  403: error('Authenticated but not allowed'),
  404: error('Not found'),
  409: error('Conflicts with current state'),
  429: error('Rate limited'),
};

const newPassword = {
  type: 'string',
  minLength: 8,
  maxLength: 72,
  description: 'At least one letter and one digit',
};
const message = json({ type: 'object', properties: { message: { type: 'string' } } });

const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'OTHER'];
const eventInput = {
  code: {
    type: 'string',
    pattern: '^[A-Za-z0-9-]{3,20}$',
    example: 'ROCK-2027',
    description: '3-20 letters, digits or hyphens; trimmed, upper-cased, unique case-insensitively',
  },
  name: { type: 'string', minLength: 1, maxLength: 200, example: 'Rock Night' },
  venue: { type: 'string', minLength: 1, maxLength: 200, example: 'City Arena' },
  category: { type: 'string', enum: CATEGORIES, description: 'Case-insensitive on input' },
  dateTime: { type: 'string', format: 'date-time', description: 'Must be in the future' },
  price: { type: 'number', minimum: 0, maximum: MAX_PRICE, multipleOf: 0.01, example: 49.99 },
  seatsAvailable: { type: 'integer', minimum: 0, maximum: 1_000_000, example: 100 },
};

/** Hand-written OpenAPI 3.0 description of the API; a test keeps it in sync with the routes. */
export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Event Ticket Booking API',
    version: '1.0.0',
    description:
      'Book tickets for upcoming events. Seat changes are atomic, so concurrent requests can never oversell. ' +
      'Use **Authorize** with the token from `/auth/login` to try protected endpoints.',
  },
  servers: [{ url: '/api' }],
  tags: [{ name: 'Health' }, { name: 'Auth' }, { name: 'Events' }, { name: 'Bookings' }, { name: 'Admin' }],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: { type: 'string' },
          requestId: {
            type: 'string',
            description:
              'Sent with unexpected (500) errors; matches the X-Request-Id header and the server log',
          },
          details: {
            type: 'array',
            items: { type: 'object', properties: { path: { type: 'string' }, message: { type: 'string' } } },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: ['USER', 'ADMIN'] },
        },
      },
      AuthResponse: { type: 'object', properties: { token: { type: 'string' }, user: ref('User') } },
      Event: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          ...eventInput,
          cancelledAt: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'Set when the organiser cancelled the event; it can no longer be booked',
          },
          cancellationReason: { type: 'string', nullable: true, maxLength: 500 },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      PromoCode: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          code: { type: 'string', pattern: '^[A-Z0-9_-]{3,32}$' },
          percentOff: { type: 'integer', minimum: 1, maximum: 100 },
          eventId: {
            type: 'string',
            format: 'uuid',
            nullable: true,
            description: 'Null: valid for every event',
          },
          eventName: { type: 'string', nullable: true },
          maxUses: { type: 'integer', nullable: true, description: 'Null: unlimited' },
          usedCount: { type: 'integer' },
          expiresAt: { type: 'string', format: 'date-time', nullable: true },
          active: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      WaitlistPlace: {
        type: 'object',
        properties: {
          eventId: { type: 'string', format: 'uuid' },
          position: { type: 'integer', minimum: 1, description: '1 is next in line' },
          joinedAt: { type: 'string', format: 'date-time' },
        },
      },
      EventInput: { type: 'object', required: Object.keys(eventInput), properties: eventInput },
      EventUpdate: { type: 'object', minProperties: 1, properties: eventInput },
      Booking: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          userId: { type: 'string', format: 'uuid' },
          eventId: { type: 'string', format: 'uuid' },
          tickets: { type: 'integer' },
          unitPrice: { type: 'number', description: 'Ticket price at booking time' },
          totalPrice: { type: 'number', description: 'What was paid: tickets × unitPrice − discount' },
          discount: { type: 'number', description: 'Amount the promo code took off; 0 without one' },
          promoCode: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['CONFIRMED', 'CANCELLED'] },
          bookedAt: { type: 'string', format: 'date-time' },
          cancelledAt: { type: 'string', format: 'date-time', nullable: true },
          checkedInAt: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'When the guest was checked in at the door',
          },
          event: ref('Event'),
        },
      },
      AttendeeList: {
        type: 'object',
        properties: {
          event: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              code: { type: 'string' },
              name: { type: 'string' },
              dateTime: { type: 'string', format: 'date-time' },
            },
          },
          totalTickets: { type: 'integer' },
          checkedInTickets: { type: 'integer', description: 'Tickets already checked in at the door' },
          attendees: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                bookingId: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                tickets: { type: 'integer' },
                bookedAt: { type: 'string', format: 'date-time' },
                checkedInAt: { type: 'string', format: 'date-time', nullable: true },
              },
            },
          },
        },
      },
      TicketLookup: {
        type: 'object',
        properties: {
          ticket: {
            type: 'object',
            properties: {
              bookingId: { type: 'string', format: 'uuid' },
              ref: { type: 'string', description: 'The 8-character reference printed on the ticket' },
              name: { type: 'string' },
              email: { type: 'string', format: 'email' },
              tickets: { type: 'integer' },
              status: { type: 'string', enum: ['CONFIRMED', 'CANCELLED'] },
              checkedInAt: { type: 'string', format: 'date-time', nullable: true },
            },
          },
          event: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              code: { type: 'string' },
              name: { type: 'string' },
              venue: { type: 'string' },
              dateTime: { type: 'string', format: 'date-time' },
              cancelledAt: { type: 'string', format: 'date-time', nullable: true },
            },
          },
        },
      },
      CheckIn: {
        type: 'object',
        properties: {
          result: {
            type: 'string',
            enum: ['CHECKED_IN', 'ALREADY_CHECKED_IN', 'NOT_CHECKED_IN'],
            description:
              'CHECKED_IN: this scan let the guest in. ALREADY_CHECKED_IN: the ticket was used before, at ticket.checkedInAt. NOT_CHECKED_IN: after an undo.',
          },
          ticket: {
            type: 'object',
            properties: {
              bookingId: { type: 'string', format: 'uuid' },
              ref: { type: 'string', description: 'The 8-character reference printed on the ticket' },
              name: { type: 'string' },
              email: { type: 'string', format: 'email' },
              tickets: { type: 'integer' },
              checkedInAt: { type: 'string', format: 'date-time', nullable: true },
            },
          },
          totals: {
            type: 'object',
            properties: { checkedInTickets: { type: 'integer' }, totalTickets: { type: 'integer' } },
          },
        },
      },
      EventStats: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          code: { type: 'string' },
          name: { type: 'string' },
          dateTime: { type: 'string', format: 'date-time' },
          price: { type: 'number' },
          seatsSold: { type: 'integer' },
          seatsAvailable: { type: 'integer' },
          capacity: { type: 'integer', description: 'seatsSold + seatsAvailable' },
          occupancyRate: { type: 'number', minimum: 0, maximum: 1 },
          revenue: { type: 'number' },
          confirmedBookings: { type: 'integer' },
          cancelledBookings: { type: 'integer' },
          cancelled: { type: 'boolean', description: 'The organiser cancelled this event' },
          waitlisted: { type: 'integer', description: 'People on the waitlist' },
        },
      },
      AdminStats: {
        type: 'object',
        properties: {
          totals: {
            type: 'object',
            properties: {
              events: { type: 'integer' },
              upcomingEvents: { type: 'integer' },
              ticketsSold: { type: 'integer' },
              seatsAvailable: { type: 'integer' },
              revenue: { type: 'number' },
              confirmedBookings: { type: 'integer' },
              cancelledBookings: { type: 'integer' },
              occupancyRate: { type: 'number', minimum: 0, maximum: 1 },
              waitlisted: { type: 'integer' },
            },
          },
          events: { type: 'array', items: ref('EventStats') },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness check',
        security: [],
        responses: {
          200: {
            description: 'OK',
            content: json({ type: 'object', properties: { status: { type: 'string', example: 'ok' } } }),
          },
        },
      },
    },
    '/version': {
      get: {
        tags: ['Health'],
        summary: 'Commit the running server was built from (null outside Render)',
        security: [],
        responses: {
          200: {
            description: 'OK',
            content: json({
              type: 'object',
              properties: {
                commit: {
                  type: 'string',
                  nullable: true,
                  example: '0ad3c6eb2e36f87b489d3d40c3165350761cab88',
                },
              },
            }),
          },
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new user (role USER)',
        security: [],
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['name', 'email', 'password'],
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100 },
              email: { type: 'string', format: 'email' },
              password: newPassword,
            },
          }),
        },
        responses: {
          201: { description: 'Registered', content: json(ref('AuthResponse')) },
          400: R[400],
          409: error('Email already registered'),
          429: R[429],
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in and receive a JWT',
        security: [],
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['email', 'password'],
            properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } },
          }),
        },
        responses: {
          200: { description: 'Logged in', content: json(ref('AuthResponse')) },
          400: R[400],
          401: error('Invalid email or password'),
          429: R[429],
        },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request a password reset link (same answer whether or not the account exists)',
        description:
          'Sends a single-use link that expires in 30 minutes. It is emailed through Brevo when the server has ' +
          '`BREVO_API_KEY` and `EMAIL_FROM` (`emailDelivery: true`). Otherwise the link is written to the server ' +
          'log and the answer says so, with `emailDelivery: false`, instead of claiming an email was sent.',
        security: [],
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['email'],
            properties: { email: { type: 'string', format: 'email' } },
          }),
        },
        responses: {
          202: {
            description: 'Accepted',
            content: json({
              type: 'object',
              required: ['message', 'emailDelivery'],
              properties: { message: { type: 'string' }, emailDelivery: { type: 'boolean' } },
            }),
          },
          400: R[400],
          429: R[429],
        },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Set a new password with a reset link token; signs out every session',
        security: [],
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['token', 'password'],
            properties: { token: { type: 'string' }, password: newPassword },
          }),
        },
        responses: {
          200: { description: 'Password reset', content: message },
          400: error('Validation failed, or the link is invalid, used or expired'),
          429: R[429],
        },
      },
    },
    '/auth/change-password': {
      post: {
        tags: ['Auth'],
        summary: 'Change your password; other sessions are signed out and a fresh token is returned',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['currentPassword', 'newPassword'],
            properties: { currentPassword: { type: 'string' }, newPassword },
          }),
        },
        responses: {
          200: { description: 'Changed', content: json(ref('AuthResponse')) },
          400: error('Validation failed, wrong current password, or unchanged password'),
          401: R[401],
          403: error('A protected demo account (PROTECTED_ACCOUNTS) cannot change its password'),
          429: R[429],
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current user',
        responses: {
          200: { description: 'OK', content: json({ type: 'object', properties: { user: ref('User') } }) },
          401: R[401],
        },
      },
    },
    '/events': {
      get: {
        tags: ['Events'],
        summary: 'List upcoming events, soonest first',
        responses: {
          200: { description: 'OK', content: json({ type: 'array', items: ref('Event') }) },
          401: R[401],
        },
      },
      post: {
        tags: ['Events'],
        summary: 'Create an event (admin)',
        requestBody: { required: true, content: json(ref('EventInput')) },
        responses: {
          201: { description: 'Created', content: json(ref('Event')) },
          400: R[400],
          401: R[401],
          403: R[403],
          409: error('Event code already exists'),
        },
      },
    },
    '/events/search': {
      get: {
        tags: ['Events'],
        summary: 'Search events',
        parameters: [
          { name: 'name', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive contains' },
          {
            name: 'venue',
            in: 'query',
            schema: { type: 'string' },
            description: 'Case-insensitive contains',
          },
          { name: 'category', in: 'query', schema: { type: 'string', enum: CATEGORIES } },
          {
            name: 'from',
            in: 'query',
            schema: { type: 'string', format: 'date-time' },
            description: 'Inclusive',
          },
          {
            name: 'to',
            in: 'query',
            schema: { type: 'string', format: 'date-time' },
            description: 'Inclusive',
          },
          { name: 'minPrice', in: 'query', schema: { type: 'number', minimum: 0 } },
          { name: 'maxPrice', in: 'query', schema: { type: 'number', minimum: 0 } },
          { name: 'includePast', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          200: { description: 'OK', content: json({ type: 'array', items: ref('Event') }) },
          400: R[400],
          401: R[401],
        },
      },
    },
    '/events/{id}': {
      parameters: [idParam('Event')],
      get: {
        tags: ['Events'],
        summary: 'Get one event',
        responses: { 200: { description: 'OK', content: json(ref('Event')) }, 401: R[401], 404: R[404] },
      },
      put: {
        tags: ['Events'],
        summary: 'Update an event (admin)',
        requestBody: { required: true, content: json(ref('EventUpdate')) },
        responses: {
          200: { description: 'Updated', content: json(ref('Event')) },
          400: R[400],
          401: R[401],
          403: R[403],
          404: R[404],
          409: error('Event code already exists, or the event was cancelled or has already started'),
        },
      },
      delete: {
        tags: ['Events'],
        summary: 'Delete an event (admin)',
        responses: {
          204: { description: 'Deleted' },
          401: R[401],
          403: R[403],
          404: R[404],
          409: error('Upcoming event has confirmed bookings'),
        },
      },
    },
    '/events/{id}/add-seats': {
      parameters: [idParam('Event')],
      post: {
        tags: ['Events'],
        summary: 'Add seats to an event (admin)',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['seats'],
            properties: { seats: { type: 'integer', minimum: 1, maximum: MAX_SEATS_PER_REQUEST } },
          }),
        },
        responses: {
          200: { description: 'Updated', content: json(ref('Event')) },
          400: R[400],
          401: R[401],
          403: R[403],
          404: R[404],
          409: error(
            'The event has already started or was cancelled, or the total would pass 1,000,000 seats',
          ),
        },
      },
    },
    '/events/{id}/cancel': {
      parameters: [idParam('Event')],
      post: {
        tags: ['Events'],
        summary:
          'Cancel an upcoming event (admin): cancels its bookings, releases seats and clears the waitlist',
        description:
          'Guests and people on the waitlist each get a notice, emailed through Brevo when email is set up and ' +
          'written to the server log otherwise.',
        requestBody: {
          required: false,
          content: json({
            type: 'object',
            properties: { reason: { type: 'string', maxLength: 500, description: 'Shown to guests' } },
          }),
        },
        responses: {
          200: {
            description: 'Cancelled',
            content: json({
              type: 'object',
              properties: {
                event: ref('Event'),
                cancelledBookings: { type: 'integer' },
                releasedTickets: { type: 'integer' },
              },
            }),
          },
          400: R[400],
          401: R[401],
          403: R[403],
          404: R[404],
          409: error('Already cancelled, or the event has already started'),
        },
      },
    },
    '/events/{id}/waitlist': {
      parameters: [idParam('Event')],
      post: {
        tags: ['Bookings'],
        summary: 'Join the waitlist of a sold-out event',
        description:
          'When seats free up, everyone waiting is taken off the list and the seats go to whoever books first. ' +
          'Each person gets a notice, emailed through Brevo when email is set up and written to the server log ' +
          'otherwise.',
        responses: {
          200: {
            description: 'Already on the waitlist; your current place',
            content: json(ref('WaitlistPlace')),
          },
          201: { description: 'Joined', content: json(ref('WaitlistPlace')) },
          401: R[401],
          404: R[404],
          409: error(
            'Seats are available, the event started or was cancelled, or you already hold the ticket limit',
          ),
        },
      },
      delete: {
        tags: ['Bookings'],
        summary: 'Leave the waitlist',
        responses: {
          204: { description: 'Left' },
          401: R[401],
          404: error('Not on the waitlist for this event'),
        },
      },
    },
    '/waitlist/me': {
      get: {
        tags: ['Bookings'],
        summary: 'Your waitlist places, with each event',
        responses: {
          200: {
            description: 'OK',
            content: json({
              type: 'array',
              items: {
                allOf: [ref('WaitlistPlace'), { type: 'object', properties: { event: ref('Event') } }],
              },
            }),
          },
          401: R[401],
        },
      },
    },
    '/events/{id}/promo-check': {
      parameters: [idParam('Event')],
      post: {
        tags: ['Bookings'],
        summary: 'Preview what a promo code takes off a booking, without using it',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['code', 'tickets'],
            properties: {
              code: { type: 'string' },
              tickets: { type: 'integer', minimum: 1, maximum: MAX_TICKETS_PER_BOOKING },
            },
          }),
        },
        responses: {
          200: {
            description: 'The discount',
            content: json({
              type: 'object',
              properties: {
                code: { type: 'string' },
                percentOff: { type: 'integer' },
                subtotal: { type: 'number' },
                discount: { type: 'number' },
                total: { type: 'number' },
              },
            }),
          },
          400: error(
            'Validation failed, or the code is unknown, inactive, expired, used up or for another event',
          ),
          401: R[401],
          404: R[404],
          409: error('The event has started or was cancelled'),
        },
      },
    },
    '/events/{id}/book': {
      parameters: [idParam('Event')],
      post: {
        tags: ['Bookings'],
        summary: 'Book tickets (atomic, never oversells, safe to retry with an Idempotency-Key)',
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            description:
              'Optional client-generated id for this booking attempt (a UUID is ideal). Sending the same key again ' +
              'returns the original booking with status 200 and `Idempotent-Replayed: true` instead of booking twice.',
            schema: { type: 'string', pattern: '^[A-Za-z0-9_.:-]{1,100}$' },
          },
        ],
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['tickets'],
            properties: {
              tickets: { type: 'integer', minimum: 1, maximum: MAX_TICKETS_PER_BOOKING },
              promoCode: { type: 'string', nullable: true, description: 'Optional promo code, any case' },
            },
          }),
        },
        responses: {
          200: {
            description: 'Replay of an earlier request with the same Idempotency-Key',
            content: json(ref('Booking')),
          },
          201: { description: 'Booked', content: json(ref('Booking')) },
          400: error(
            'Validation failed, or the promo code is unknown, inactive, expired, used up or for another event',
          ),
          401: R[401],
          404: R[404],
          409: error(
            'Not enough seats, sold out, event started or cancelled, or over 10 tickets per person for this event',
          ),
          422: error('Idempotency-Key already used for a different booking request'),
        },
      },
    },
    '/bookings/me': {
      get: {
        tags: ['Bookings'],
        summary: "Caller's bookings, newest first",
        responses: {
          200: { description: 'OK', content: json({ type: 'array', items: ref('Booking') }) },
          401: R[401],
        },
      },
    },
    '/bookings/{id}/cancel': {
      parameters: [idParam('Booking')],
      post: {
        tags: ['Bookings'],
        summary: 'Cancel own booking before the event starts; seats are returned',
        responses: {
          200: { description: 'Cancelled', content: json(ref('Booking')) },
          401: R[401],
          403: error('Not your booking'),
          404: R[404],
          409: error('Already cancelled, checked in at the door, or event started'),
        },
      },
    },
    '/bookings/{id}/calendar.ics': {
      parameters: [idParam('Booking')],
      get: {
        tags: ['Bookings'],
        summary: 'Download your booking as an iCalendar (.ics) file',
        responses: {
          200: {
            description: 'iCalendar file (two-hour entry at the event time)',
            content: { 'text/calendar': { schema: { type: 'string' } } },
          },
          401: R[401],
          403: error('Not your booking'),
          404: R[404],
        },
      },
    },
    '/admin/events/{id}/attendees': {
      parameters: [
        idParam('Event'),
        {
          name: 'format',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['json', 'csv'], default: 'json' },
        },
      ],
      get: {
        tags: ['Admin'],
        summary:
          'Attendee list (confirmed bookings) for one event, as JSON or a spreadsheet-safe CSV (admin)',
        responses: {
          200: {
            description: 'OK',
            content: { ...json(ref('AttendeeList')), 'text/csv': { schema: { type: 'string' } } },
          },
          400: R[400],
          401: R[401],
          403: R[403],
          404: R[404],
        },
      },
    },
    '/admin/events/{id}/check-in': {
      parameters: [idParam('Event')],
      post: {
        tags: ['Admin'],
        summary: 'Check a guest in at the door with their ticket code (admin)',
        description:
          'Accepts the QR link (https://<site>/check-in/<booking id>), the older QR text (TICKETHIVE:<booking id>), the bare booking id or the 8-character reference. A ticket is checked in once; a repeat scan returns ALREADY_CHECKED_IN with the first check-in time. Check-in closes 24 hours after the event starts.',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['code'],
            properties: {
              code: {
                type: 'string',
                maxLength: 200,
                example: 'https://tickethive.example.com/check-in/3f2b...',
              },
            },
          }),
        },
        responses: {
          200: { description: 'Checked in, or already checked in', content: json(ref('CheckIn')) },
          400: error('Empty code or not a TicketHive ticket'),
          401: R[401],
          403: R[403],
          404: error('Unknown event, or no booking for this event matches the code'),
          409: error(
            'Cancelled booking or event, ticket for another event, ambiguous reference, or check-in closed',
          ),
        },
      },
    },
    '/admin/tickets/{bookingId}': {
      parameters: [
        {
          name: 'bookingId',
          in: 'path',
          required: true,
          description: 'Booking id, as in the ticket link',
          schema: { type: 'string', format: 'uuid' },
        },
      ],
      get: {
        tags: ['Admin'],
        summary: 'Look up one ticket and its event before checking it in (admin)',
        description:
          'What door staff see after opening a ticket link with a phone camera. Reads only; check the guest in with POST /admin/events/{id}/check-in.',
        responses: {
          200: { description: 'The ticket and its event', content: json(ref('TicketLookup')) },
          401: R[401],
          403: R[403],
          404: error('No booking matches this ticket'),
        },
      },
    },
    '/admin/events/{id}/check-in/{bookingId}': {
      parameters: [
        idParam('Event'),
        {
          name: 'bookingId',
          in: 'path',
          required: true,
          description: 'Booking id',
          schema: { type: 'string', format: 'uuid' },
        },
      ],
      delete: {
        tags: ['Admin'],
        summary: 'Undo a mistaken check-in (admin)',
        responses: {
          200: { description: 'No longer checked in', content: json(ref('CheckIn')) },
          401: R[401],
          403: R[403],
          404: error('Unknown event, or the booking is not for this event'),
        },
      },
    },
    '/admin/promo-codes': {
      get: {
        tags: ['Admin'],
        summary: 'List promo codes with their usage (admin)',
        responses: {
          200: { description: 'OK', content: json({ type: 'array', items: ref('PromoCode') }) },
          401: R[401],
          403: R[403],
        },
      },
      post: {
        tags: ['Admin'],
        summary: 'Create a promo code (admin)',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['code', 'percentOff'],
            properties: {
              code: { type: 'string', pattern: '^[A-Za-z0-9_-]{3,32}$', description: 'Stored in capitals' },
              percentOff: { type: 'integer', minimum: 1, maximum: 100 },
              eventId: { type: 'string', format: 'uuid', nullable: true },
              maxUses: { type: 'integer', minimum: 1, nullable: true },
              expiresAt: { type: 'string', format: 'date-time', nullable: true },
            },
          }),
        },
        responses: {
          201: { description: 'Created', content: json(ref('PromoCode')) },
          400: R[400],
          401: R[401],
          403: R[403],
          404: error('Event not found'),
          409: error('Code already exists'),
        },
      },
    },
    '/admin/promo-codes/{id}/deactivate': {
      parameters: [idParam('Promo code')],
      post: {
        tags: ['Admin'],
        summary: 'Switch a promo code off (admin); bookings already made keep their discount',
        responses: {
          200: { description: 'Switched off', content: json(ref('PromoCode')) },
          401: R[401],
          403: R[403],
          404: R[404],
        },
      },
    },
    '/admin/stats': {
      get: {
        tags: ['Admin'],
        summary: 'Sales dashboard: seats sold, revenue and occupancy (admin)',
        responses: { 200: { description: 'OK', content: json(ref('AdminStats')) }, 401: R[401], 403: R[403] },
      },
    },
    '/admin/email-check': {
      post: {
        tags: ['Admin'],
        summary: 'Send a test email to check delivery (admin)',
        description:
          "Sends one test email to `to`, or to the admin's own address. A 502 carries the email service's own reason (never the key); a 503 means email isn't set up.",
        requestBody: {
          content: json({ type: 'object', properties: { to: { type: 'string', format: 'email' } } }),
        },
        responses: {
          200: {
            description: 'Sent',
            content: json({
              type: 'object',
              properties: { sent: { type: 'boolean' }, to: { type: 'string', format: 'email' } },
              required: ['sent', 'to'],
            }),
          },
          400: R[400],
          401: R[401],
          403: R[403],
          502: {
            description: 'The email service refused the email or could not be reached',
            content: json(ref('Error')),
          },
          503: { description: 'Email is not set up on the server', content: json(ref('Error')) },
        },
      },
    },
  },
} as const;
