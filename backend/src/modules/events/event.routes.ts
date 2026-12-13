import { RequestHandler, Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { toEventDto } from './event.dto';
import {
  addSeatsSchema,
  cancelEventSchema,
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from './event.schemas';
import { EventService } from './event.service';

/** Mounted under /api/events behind `authenticate`; `adminOnly` guards writes. */
export function eventRouter(service: EventService, adminOnly: RequestHandler): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json((await service.listUpcoming()).map(toEventDto));
    }),
  );

  // Declared before "/:id" so "search" is not treated as an id.
  router.get(
    '/search',
    asyncHandler(async (req, res) => {
      const events = await service.search(parseOrThrow(searchEventsSchema, req.query));
      res.json(events.map(toEventDto));
    }),
  );

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      res.json(toEventDto(await service.getById(req.params.id)));
    }),
  );

  router.post(
    '/',
    adminOnly,
    asyncHandler(async (req, res) => {
      res.status(201).json(toEventDto(await service.create(parseOrThrow(createEventSchema, req.body))));
    }),
  );

  router.put(
    '/:id',
    adminOnly,
    asyncHandler(async (req, res) => {
      res.json(toEventDto(await service.update(req.params.id, parseOrThrow(updateEventSchema, req.body))));
    }),
  );

  router.delete(
    '/:id',
    adminOnly,
    asyncHandler(async (req, res) => {
      await service.delete(req.params.id);
      res.status(204).end();
    }),
  );

  router.post(
    '/:id/add-seats',
    adminOnly,
    asyncHandler(async (req, res) => {
      const { seats } = parseOrThrow(addSeatsSchema, req.body);
      res.json(toEventDto(await service.addSeats(req.params.id, seats)));
    }),
  );

  router.post(
    '/:id/cancel',
    adminOnly,
    asyncHandler(async (req, res) => {
      const { reason } = parseOrThrow(cancelEventSchema, req.body);
      const { event, ...summary } = await service.cancel(req.params.id, reason);
      res.json({ event: toEventDto(event), ...summary });
    }),
  );

  return router;
}
