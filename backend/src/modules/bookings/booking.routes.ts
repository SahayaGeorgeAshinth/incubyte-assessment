import { Router } from 'express';
import { currentUser } from '../../middleware/auth';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { toBookingDto } from './booking.dto';
import { bookTicketsSchema, parseIdempotencyKey } from './booking.schemas';
import { BookingService } from './booking.service';
import { bookingToIcs } from './calendar';

/** POST /api/events/:id/book — mounted on the events path, behind `authenticate`. */
export function eventBookingRouter(service: BookingService): Router {
  const router = Router();
  router.post(
    '/:id/book',
    asyncHandler(async (req, res) => {
      const { tickets, promoCode } = parseOrThrow(bookTicketsSchema, req.body);
      const key = parseIdempotencyKey(req.get('Idempotency-Key'));
      const { booking, replayed } = await service.book(
        currentUser(req).id,
        req.params.id,
        tickets,
        key,
        promoCode,
      );
      if (replayed) res.set('Idempotent-Replayed', 'true');
      res.status(replayed ? 200 : 201).json(toBookingDto(booking));
    }),
  );
  return router;
}

/** /api/bookings — the caller's own bookings. */
export function bookingRouter(service: BookingService): Router {
  const router = Router();

  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      res.json((await service.listForUser(currentUser(req).id)).map(toBookingDto));
    }),
  );

  router.get(
    '/:id/calendar.ics',
    asyncHandler(async (req, res) => {
      const booking = await service.getOwned(currentUser(req).id, req.params.id);
      res
        .status(200)
        .set({
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="tickethive-${booking.event.code}.ics"`,
          'Cache-Control': 'no-store',
        })
        .send(bookingToIcs(booking));
    }),
  );

  router.post(
    '/:id/cancel',
    asyncHandler(async (req, res) => {
      res.json(toBookingDto(await service.cancel(currentUser(req).id, req.params.id)));
    }),
  );

  return router;
}
