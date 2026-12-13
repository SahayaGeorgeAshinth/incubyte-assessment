import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { createPromoCodeSchema, promoCheckSchema } from './promo.schemas';
import { PromoCodeService, PromoCodeWithEvent } from './promo.service';

export const toPromoCodeDto = (p: PromoCodeWithEvent) => ({
  id: p.id,
  code: p.code,
  percentOff: p.percentOff,
  eventId: p.eventId,
  eventName: p.event?.name ?? null,
  maxUses: p.maxUses,
  usedCount: p.usedCount,
  expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
  active: p.active,
  createdAt: p.createdAt.toISOString(),
});

/** /api/admin/promo-codes — mounted behind `authenticate` and the admin role check. */
export function promoAdminRouter(service: PromoCodeService): Router {
  const router = Router();
  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json((await service.list()).map(toPromoCodeDto));
    }),
  );
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(createPromoCodeSchema, req.body);
      res.status(201).json(toPromoCodeDto(await service.create(input)));
    }),
  );
  router.post(
    '/:id/deactivate',
    asyncHandler(async (req, res) => {
      res.json(toPromoCodeDto(await service.deactivate(req.params.id)));
    }),
  );
  return router;
}

/** POST /api/events/:id/promo-check — previews a code's discount for a signed-in customer. */
export function eventPromoRouter(service: PromoCodeService): Router {
  const router = Router();
  router.post(
    '/:id/promo-check',
    asyncHandler(async (req, res) => {
      const { code, tickets } = parseOrThrow(promoCheckSchema, req.body);
      const q = await service.quote(req.params.id, code!, tickets);
      res.json({
        code: q.code,
        percentOff: q.percentOff,
        subtotal: q.subtotal.toNumber(),
        discount: q.discount.toNumber(),
        total: q.total.toNumber(),
      });
    }),
  );
  return router;
}
