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
  /** When the guest was checked in at the door; null until then. */
  checkedInAt?: string | null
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

/** Per-event sales figures from GET /admin/stats. */
export interface EventStats {
  id: string
  code: string
  name: string
  dateTime: string
  price: number
  seatsSold: number
  seatsAvailable: number
  /** seatsSold + seatsAvailable */
  capacity: number
  /** 0..1 */
  occupancyRate: number
  revenue: number
  confirmedBookings: number
  cancelledBookings: number
}

export interface AdminStats {
  totals: {
    events: number
    upcomingEvents: number
    ticketsSold: number
    seatsAvailable: number
    revenue: number
    confirmedBookings: number
    cancelledBookings: number
    occupancyRate: number
  }
  events: EventStats[]
}

export interface Attendee {
  bookingId: string
  name: string
  email: string
  tickets: number
  bookedAt: string
  checkedInAt?: string | null
}

export interface AttendeeList {
  event: { id: string; code: string; name: string; dateTime: string }
  totalTickets: number
  checkedInTickets?: number
  attendees: Attendee[]
}

/** POST /admin/events/:id/check-in and its undo. */
export interface CheckInResponse {
  result: 'CHECKED_IN' | 'ALREADY_CHECKED_IN' | 'NOT_CHECKED_IN'
  ticket: { bookingId: string; ref: string; name: string; email: string; tickets: number; checkedInAt: string | null }
  totals: { checkedInTickets: number; totalTickets: number }
}
