CREATE TABLE "fleet_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "assetId" TEXT,
  "cabinetId" TEXT,
  "kind" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL UNIQUE,
  "details" JSONB,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "vehicle_assets" ADD COLUMN "operatingArea" TEXT;
CREATE INDEX "vehicle_assets_operatingArea_idx" ON "vehicle_assets"("operatingArea");
CREATE INDEX "fleet_events_assetId_occurredAt_idx" ON "fleet_events"("assetId", "occurredAt" DESC);
CREATE INDEX "fleet_events_cabinetId_occurredAt_idx" ON "fleet_events"("cabinetId", "occurredAt" DESC);
CREATE TABLE "fleet_alerts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dedupeKey" TEXT NOT NULL UNIQUE,
  "assetId" TEXT,
  "cabinetId" TEXT,
  "kind" TEXT NOT NULL,
  "severity" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "ownerId" TEXT,
  "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acknowledgedAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3)
);
CREATE INDEX "fleet_alerts_status_lastSeenAt_idx" ON "fleet_alerts"("status", "lastSeenAt" DESC);
CREATE TABLE "fleet_tasks" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'open',
  "priority" TEXT NOT NULL DEFAULT 'normal',
  "assetId" TEXT,
  "cabinetId" TEXT,
  "alertId" TEXT,
  "assigneeId" TEXT,
  "createdBy" TEXT NOT NULL,
  "completedBy" TEXT,
  "dueAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "fleet_tasks_status_dueAt_idx" ON "fleet_tasks"("status", "dueAt");
CREATE UNIQUE INDEX "fleet_tasks_alertId_key" ON "fleet_tasks"("alertId");
CREATE INDEX "fleet_tasks_assetId_createdAt_idx" ON "fleet_tasks"("assetId", "createdAt" DESC);
ALTER TABLE "fleet_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fleet_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fleet_tasks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "fleet_trips" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "externalId" TEXT NOT NULL UNIQUE,
  "assetId" TEXT NOT NULL,
  "riderId" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  "distanceKm" DOUBLE PRECISION,
  "source" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "fleet_trips_assetId_startedAt_idx" ON "fleet_trips"("assetId", "startedAt" DESC);
ALTER TABLE "fleet_trips" ENABLE ROW LEVEL SECURITY;
