import { Router } from 'express';
import { currentUser } from '../../middleware/auth';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { toBookingDto } from './booking.dto';
import { bookTicketsSchema } from './booking.schemas';
import { BookingService } from './booking.service';

/** POST /api/events/:id/book — mounted on the events path, behind `authenticate`. */
export function eventBookingRouter(service: BookingService): Router {
  const router = Router();
  router.post(
    '/:id/book',
    asyncHandler(async (req, res) => {
      const { tickets } = parseOrThrow(bookTicketsSchema, req.body);
      const booking = await service.book(currentUser(req).id, req.params.id, tickets);
      res.status(201).json(toBookingDto(booking));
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

  router.post(
    '/:id/cancel',
    asyncHandler(async (req, res) => {
      res.json(toBookingDto(await service.cancel(currentUser(req).id, req.params.id)));
    }),
  );

  return router;
}
