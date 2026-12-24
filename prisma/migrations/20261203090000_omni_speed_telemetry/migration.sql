ALTER TABLE "vehicle_telemetry" ADD COLUMN "speedKmh" DOUBLE PRECISION;
ALTER TABLE "vehicle_telemetry" ADD COLUMN "distanceKm" DOUBLE PRECISION;
ALTER TABLE "vehicle_telemetry" ADD COLUMN "source" TEXT;

CREATE INDEX "vehicle_telemetry_assetId_source_observedAt_idx"
ON "vehicle_telemetry" ("assetId", "source", "observedAt" DESC);
