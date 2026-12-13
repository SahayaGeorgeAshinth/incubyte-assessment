-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "idempotencyKey" TEXT;

-- CreateIndex: NULL keys (requests sent without the header) never collide.
CREATE UNIQUE INDEX "Booking_userId_idempotencyKey_key" ON "Booking"("userId", "idempotencyKey");
