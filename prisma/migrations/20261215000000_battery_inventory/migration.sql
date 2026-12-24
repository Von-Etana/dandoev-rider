CREATE TABLE IF NOT EXISTS "swap_batteries" (
  "id" TEXT PRIMARY KEY,
  "serialNumber" TEXT NOT NULL UNIQUE,
  "model" TEXT NOT NULL DEFAULT 'DandoEv 48V 30Ah',
  "capacityAh" INTEGER NOT NULL DEFAULT 30,
  "voltageV" INTEGER NOT NULL DEFAULT 48,
  "stateOfCharge" INTEGER NOT NULL DEFAULT 100,
  "cycleCount" INTEGER NOT NULL DEFAULT 0,
  "healthStatus" TEXT NOT NULL DEFAULT 'healthy',
  "status" TEXT NOT NULL DEFAULT 'in_station',
  "cabinetId" TEXT REFERENCES "swap_cabinets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "swap_batteries_cabinetId_idx" ON "swap_batteries"("cabinetId");
CREATE INDEX IF NOT EXISTS "swap_batteries_status_idx" ON "swap_batteries"("status");
