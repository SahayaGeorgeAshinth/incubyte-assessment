export type Role = 'USER' | 'ADMIN'
export interface User { id: string; name: string; email: string; role: Role }

export const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'OTHER'] as const
export type Category = (typeof CATEGORIES)[number]

export interface EventItem {
  id: string
  code: string
  name: string
  venue: string
  category: Category
  dateTime: string
  price: number
  seatsAvailable: number
  createdAt?: string
  updatedAt?: string
}

export type BookingStatus = 'CONFIRMED' | 'CANCELLED'
export interface Booking {
  id: string
  userId: string
  eventId: string
  tickets: number
  totalPrice: number
  /** Price per ticket at booking time. */
  unitPrice?: number
  bookedAt: string
  status: BookingStatus
  cancelledAt: string | null
  event: EventItem
}

export interface AuthResponse { token: string; user: User }

export interface EventFilters {
  name?: string
  venue?: string
  category?: string
  from?: string
  to?: string
  minPrice?: string
  maxPrice?: string
  includePast?: boolean
}

export type EventInput = Pick<EventItem, 'code' | 'name' | 'venue' | 'category' | 'dateTime' | 'price' | 'seatsAvailable'>
