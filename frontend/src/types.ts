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
  /** Set when the organiser cancelled the event; it can no longer be booked. */
  cancelledAt?: string | null
  cancellationReason?: string | null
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
  /** Amount a promo code took off the total; 0 without one. */
  discount?: number
  promoCode?: string | null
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
  /** True when the organiser cancelled the event. */
  cancelled?: boolean
  /** People waiting for a seat. */
  waitlisted?: number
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
    waitlisted?: number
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

/** GET /admin/tickets/:bookingId: one ticket as door staff see it after opening its link. */
export interface TicketLookup {
  ticket: { bookingId: string; ref: string; name: string; email: string; tickets: number; status: BookingStatus; checkedInAt: string | null }
  event: { id: string; code: string; name: string; venue: string; dateTime: string; cancelledAt: string | null }
}

/** A place on a sold-out event's waitlist. Position 1 is next in line. */
export interface WaitlistPlace { eventId: string; position: number; joinedAt: string }
export interface WaitlistEntry extends WaitlistPlace { event: EventItem }

/** POST /events/:id/cancel */
export interface EventCancellation { event: EventItem; cancelledBookings: number; releasedTickets: number }

/** A percentage discount admins hand out (GET /admin/promo-codes). */
export interface PromoCode {
  id: string
  code: string
  percentOff: number
  /** Null: valid for every event. */
  eventId: string | null
  eventName: string | null
  /** Null: unlimited. */
  maxUses: number | null
  usedCount: number
  expiresAt: string | null
  active: boolean
  createdAt: string
}

export interface PromoCodeInput { code: string; percentOff: number; eventId?: string; maxUses?: number; expiresAt?: string }

/** POST /events/:id/promo-check */
export interface PromoQuote { code: string; percentOff: number; subtotal: number; discount: number; total: number }

/** POST /auth/forgot-password. emailDelivery is false while the site has no email service, so no link will arrive. */
export interface ForgotPasswordResult {
  message: string
  emailDelivery?: boolean
}
