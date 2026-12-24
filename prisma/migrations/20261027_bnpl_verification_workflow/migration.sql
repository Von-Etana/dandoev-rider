ALTER TABLE "loans"
  ADD COLUMN "agreementAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "agreementVersion" TEXT,
  ADD COLUMN "agreementIpAddress" TEXT,
  ADD COLUMN "agreementUserAgent" TEXT;

ALTER TABLE "guarantors"
  ADD COLUMN "monoAccountId" TEXT,
  ADD COLUMN "verifiedAt" TIMESTAMP(3),
  ADD COLUMN "agreementAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "inviteTokenHash" TEXT,
  ADD COLUMN "inviteExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "guarantors_inviteTokenHash_key" ON "guarantors"("inviteTokenHash");
