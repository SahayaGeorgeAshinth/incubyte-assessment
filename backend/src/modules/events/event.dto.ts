import { Event } from '@prisma/client';

/** Wire format for an event: money as a number, dates as ISO strings. */
export interface EventDto {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Event['category'];
  dateTime: string;
  price: number;
  seatsAvailable: number;
  /** Set when the organiser cancelled the event. */
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export const toEventDto = (event: Event): EventDto => ({
  id: event.id,
  code: event.code,
  name: event.name,
  venue: event.venue,
  category: event.category,
  dateTime: event.dateTime.toISOString(),
  price: event.price.toNumber(),
  seatsAvailable: event.seatsAvailable,
  cancelledAt: event.cancelledAt ? event.cancelledAt.toISOString() : null,
  cancellationReason: event.cancellationReason,
  createdAt: event.createdAt.toISOString(),
  updatedAt: event.updatedAt.toISOString(),
});
