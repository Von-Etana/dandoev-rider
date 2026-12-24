ALTER TABLE "guarantors"
  ADD COLUMN "proofOfAddressUrl" TEXT,
  ADD COLUMN "workIdUrl" TEXT,
  ADD COLUMN "occupation" TEXT,
  ADD COLUMN "inviteUrl" TEXT,
  ADD COLUMN "inviteDeliveryStatus" TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN "inviteDeliveryChannel" TEXT,
  ADD COLUMN "inviteSentAt" TIMESTAMP(3),
  ADD COLUMN "inviteDeliveredAt" TIMESTAMP(3),
  ADD COLUMN "inviteOpenedAt" TIMESTAMP(3),
  ADD COLUMN "inviteFailedAt" TIMESTAMP(3),
  ADD COLUMN "inviteFailureReason" TEXT;

CREATE TABLE "phone_otp_challenges" (
  "id" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "pinId" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "phone_otp_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "phone_otp_challenges_pinId_key" ON "phone_otp_challenges"("pinId");
CREATE INDEX "phone_otp_challenges_phone_purpose_idx" ON "phone_otp_challenges"("phone", "purpose");

