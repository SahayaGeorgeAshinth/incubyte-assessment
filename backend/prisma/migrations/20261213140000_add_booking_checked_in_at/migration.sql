-- AlterTable: when the guest was checked in at the door; NULL until then.
ALTER TABLE "Booking" ADD COLUMN "checkedInAt" TIMESTAMP(3);
