import { Router } from 'express';
import { currentUser } from '../../middleware/auth';
import { asyncHandler } from '../../utils/asyncHandler';
import { toEventDto } from '../events/event.dto';
import { WaitlistPlace, WaitlistService } from './waitlist.service';

const toPlaceDto = (place: WaitlistPlace) => ({
  eventId: place.entry.eventId,
  position: place.position,
  joinedAt: place.entry.createdAt.toISOString(),
});

/** POST/DELETE /api/events/:id/waitlist — mounted on the events path, behind `authenticate`. */
export function eventWaitlistRouter(service: WaitlistService): Router {
  const router = Router();
  router.post(
    '/:id/waitlist',
    asyncHandler(async (req, res) => {
      const { place, created } = await service.join(currentUser(req).id, req.params.id);
      res.status(created ? 201 : 200).json(toPlaceDto(place));
    }),
  );
  router.delete(
    '/:id/waitlist',
    asyncHandler(async (req, res) => {
      await service.leave(currentUser(req).id, req.params.id);
      res.status(204).end();
    }),
  );
  return router;
}

/** GET /api/waitlist/me — the caller's waitlist places. */
export function waitlistRouter(service: WaitlistService): Router {
  const router = Router();
  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      const places = await service.listForUser(currentUser(req).id);
      res.json(places.map((place) => ({ ...toPlaceDto(place), event: toEventDto(place.event) })));
    }),
  );
  return router;
}
