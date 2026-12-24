ALTER TABLE "vehicle_assets" ADD COLUMN "accessCapabilities" JSONB;
ALTER TABLE "vehicle_assets" ADD COLUMN "panelButtonState" TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE "vehicle_assets" ADD COLUMN "panelButtonConfirmedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "vehicle_commands_one_pending_per_asset" ON "vehicle_commands"("assetId") WHERE "status" IN ('requested','queued','dispatched','acknowledged');
