import { Booking, Event } from '@prisma/client';
import { EventDto, toEventDto } from '../events/event.dto';

export type BookingWithEvent = Booking & { event: Event };

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  /** Amount the promo code took off; 0 without one. */
  discount: number;
  promoCode: string | null;
  status: Booking['status'];
  bookedAt: string;
  cancelledAt: string | null;
  checkedInAt: string | null;
  event: EventDto;
}

export const toBookingDto = (booking: BookingWithEvent): BookingDto => ({
  id: booking.id,
  userId: booking.userId,
  eventId: booking.eventId,
  tickets: booking.tickets,
  unitPrice: booking.unitPrice.toNumber(),
  totalPrice: booking.totalPrice.toNumber(),
  discount: booking.discount.toNumber(),
  promoCode: booking.promoCode,
  status: booking.status,
  bookedAt: booking.bookedAt.toISOString(),
  cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
  checkedInAt: booking.checkedInAt ? booking.checkedInAt.toISOString() : null,
  event: toEventDto(booking.event),
});
