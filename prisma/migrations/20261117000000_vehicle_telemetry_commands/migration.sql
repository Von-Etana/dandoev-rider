CREATE TABLE "vehicle_telemetry" (
  "id" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "lockState" TEXT NOT NULL DEFAULT 'unknown',
  "batteryPercent" INTEGER,
  "iotVoltage" DOUBLE PRECISION,
  "signal" INTEGER,
  "charging" BOOLEAN,
  "observedAt" TIMESTAMP(3) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vehicle_telemetry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "vehicle_telemetry_assetId_observedAt_key" ON "vehicle_telemetry"("assetId","observedAt");
CREATE INDEX "vehicle_telemetry_assetId_observedAt_idx" ON "vehicle_telemetry"("assetId","observedAt" DESC);
ALTER TABLE "vehicle_telemetry" ADD CONSTRAINT "vehicle_telemetry_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "vehicle_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "vehicle_commands" (
  "id" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "riderId" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'requested',
  "sequence" INTEGER NOT NULL,
  "actor" INTEGER NOT NULL DEFAULT 1,
  "gatewayId" TEXT,
  "reason" TEXT,
  "resultMessage" TEXT,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "vehicle_commands_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "vehicle_commands_assetId_status_requestedAt_idx" ON "vehicle_commands"("assetId","status","requestedAt");
CREATE INDEX "vehicle_commands_riderId_requestedAt_idx" ON "vehicle_commands"("riderId","requestedAt" DESC);
ALTER TABLE "vehicle_commands" ADD CONSTRAINT "vehicle_commands_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "vehicle_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
