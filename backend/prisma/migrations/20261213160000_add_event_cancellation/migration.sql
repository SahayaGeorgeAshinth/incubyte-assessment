-- Organiser cancellation: a cancelled event keeps its row (so guests can see why
-- their booking ended) but leaves the listing and refuses new bookings.
ALTER TABLE "Event" ADD COLUMN "cancelledAt" TIMESTAMP(3),
ADD COLUMN "cancellationReason" TEXT;
