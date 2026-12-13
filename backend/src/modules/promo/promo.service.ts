import { Prisma, PrismaClient, PromoCode } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../../errors/HttpError';
import { CreatePromoCodeInput, normaliseCode } from './promo.schemas';

type Db = PrismaClient | Prisma.TransactionClient;
export type PromoCodeWithEvent = PromoCode & { event: { name: string } | null };

export interface PromoQuote {
  code: string;
  percentOff: number;
  subtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  total: Prisma.Decimal;
}

/** The amount a percentage takes off, rounded half-up to the paisa like every other price. */
export function discountFor(price: Prisma.Decimal, tickets: number, percentOff: number): Prisma.Decimal {
  return price.mul(tickets).mul(percentOff).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
const isNotFound = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025';

/**
 * Promo codes. A use is claimed inside the booking transaction with one conditional
 * update, so a code with one use left can never be spent twice, and a booking that
 * fails for any other reason gives the use back with its rollback.
 */
export class PromoCodeService {
  constructor(private readonly db: PrismaClient) {}

  async create(input: CreatePromoCodeInput): Promise<PromoCodeWithEvent> {
    if (input.eventId) {
      const event = await this.db.event.findUnique({ where: { id: input.eventId } });
      if (!event) throw new NotFoundError('Event not found');
    }
    try {
      return await this.db.promoCode.create({
        data: {
          code: input.code,
          percentOff: input.percentOff,
          eventId: input.eventId ?? null,
          maxUses: input.maxUses ?? null,
          expiresAt: input.expiresAt ?? null,
        },
        include: { event: { select: { name: true } } },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictError(`Promo code ${input.code} already exists`);
      throw err;
    }
  }

  list(): Promise<PromoCodeWithEvent[]> {
    return this.db.promoCode.findMany({
      include: { event: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { code: 'asc' }],
    });
  }

  async deactivate(id: string): Promise<PromoCodeWithEvent> {
    try {
      return await this.db.promoCode.update({
        where: { id },
        data: { active: false },
        include: { event: { select: { name: true } } },
      });
    } catch (err) {
      if (isNotFound(err)) throw new NotFoundError('Promo code not found');
      throw err;
    }
  }

  /** What a code would take off this booking, without spending a use. */
  async quote(eventId: string, rawCode: string, tickets: number, now = new Date()): Promise<PromoQuote> {
    const event = await this.db.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundError('Event not found');
    if (event.cancelledAt) throw new ConflictError('Event has been cancelled');
    if (event.dateTime <= now) throw new ConflictError('Event has already started');
    const code = normaliseCode(rawCode);
    const promo = await this.db.promoCode.findUnique({ where: { code } });
    const problem = whyUnusable(promo, code, eventId, now);
    if (problem) throw problem;
    const subtotal = event.price.mul(tickets);
    const discount = discountFor(event.price, tickets, promo!.percentOff);
    return { code, percentOff: promo!.percentOff, subtotal, discount, total: subtotal.sub(discount) };
  }

  /** Spends one use of the code for this event and returns its percentage, or explains why it can't. */
  async claim(
    tx: Db,
    rawCode: string,
    eventId: string,
    now = new Date(),
  ): Promise<{ code: string; percentOff: number }> {
    const code = normaliseCode(rawCode);
    const rows = await tx.$queryRaw<{ percentOff: number }[]>`
      UPDATE "PromoCode" SET "usedCount" = "usedCount" + 1
      WHERE "code" = ${code}
        AND "active"
        AND ("expiresAt" IS NULL OR "expiresAt" > ${now})
        AND ("eventId" IS NULL OR "eventId" = ${eventId})
        AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
      RETURNING "percentOff"`;
    if (rows.length === 1) return { code, percentOff: rows[0].percentOff };
    const promo = await tx.promoCode.findUnique({ where: { code } });
    throw whyUnusable(promo, code, eventId, now) ?? new BadRequestError(`Promo code ${code} is not valid`);
  }
}

function whyUnusable(
  promo: PromoCode | null,
  code: string,
  eventId: string,
  now: Date,
): BadRequestError | null {
  if (!promo) return new BadRequestError(`Promo code ${code} is not valid`);
  if (!promo.active) return new BadRequestError(`Promo code ${code} is no longer active`);
  if (promo.expiresAt && promo.expiresAt <= now) return new BadRequestError(`Promo code ${code} has expired`);
  if (promo.eventId && promo.eventId !== eventId) {
    return new BadRequestError(`Promo code ${code} is not valid for this event`);
  }
  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
    return new BadRequestError(`Promo code ${code} has been used up`);
  }
  return null;
}
