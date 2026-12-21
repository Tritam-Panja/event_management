-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "idempotency_key" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_key" ON "bookings"("user_id", "idempotency_key");

-- Partial unique index: at most one active unpaid hold per user per slot
CREATE UNIQUE INDEX "bookings_user_id_slot_id_pending_key" ON "bookings"("user_id", "slot_id") WHERE "status" = 'PENDING_PAYMENT';

-- Check constraint: idempotency_key length 8..64 when present
ALTER TABLE "bookings"
ADD CONSTRAINT "bookings_idempotency_key_length_check"
CHECK ("idempotency_key" IS NULL OR (char_length("idempotency_key") >= 8 AND char_length("idempotency_key") <= 64));
