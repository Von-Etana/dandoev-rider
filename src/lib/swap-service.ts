import { randomUUID } from 'node:crypto';
import prisma from '@/lib/prisma';

export interface SwapQuoteResult {
  cabinetId: string;
  categoryId: number;
  batterySn: string;
  batterySoc: number;
  priceKobo: number;
  socSource: 'swap_battery' | 'vehicle_telemetry';
}

export interface SwapOrderView {
  id: string;
  paymentStatus: string;
  paymentUrl: string | null;
  status: string;
  amountKobo: number;
  recordId: string | null;
  result: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  cabinet: { id: string; name: string };
}

/**
 * Ensure all battery swap tables exist (idempotent).
 */
export async function ensureSwapTables() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "swap_cabinets" (
      "id" TEXT PRIMARY KEY,
      "deviceCode" TEXT NOT NULL UNIQUE,
      "name" TEXT NOT NULL,
      "address" TEXT NOT NULL DEFAULT '',
      "hours" TEXT NOT NULL DEFAULT '',
      "latitude" DOUBLE PRECISION,
      "longitude" DOUBLE PRECISION,
      "enabled" BOOLEAN NOT NULL DEFAULT false,
      "categoryId" INTEGER,
      "priceKobo" INTEGER,
      "onlineStatus" INTEGER NOT NULL DEFAULT 0,
      "available" INTEGER NOT NULL DEFAULT 0,
      "ports" JSONB,
      "syncedAt" TIMESTAMP(3),
      CHECK ("priceKobo" IS NULL OR "priceKobo" > 0)
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "swap_price_tiers" (
      "id" TEXT PRIMARY KEY,
      "cabinetId" TEXT NOT NULL REFERENCES "swap_cabinets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "categoryId" INTEGER NOT NULL,
      "minSoc" INTEGER NOT NULL CHECK ("minSoc" BETWEEN 0 AND 100),
      "maxSoc" INTEGER NOT NULL CHECK ("maxSoc" BETWEEN 0 AND 100 AND "maxSoc" >= "minSoc"),
      "priceKobo" INTEGER NOT NULL CHECK ("priceKobo" > 0),
      "enabled" BOOLEAN NOT NULL DEFAULT true,
      UNIQUE("cabinetId","categoryId","minSoc","maxSoc")
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "swap_purchases" (
      "id" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "cabinetId" TEXT NOT NULL REFERENCES "swap_cabinets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      "requestKey" TEXT NOT NULL,
      "amountKobo" INTEGER NOT NULL CHECK ("amountKobo" > 0),
      "categoryId" INTEGER NOT NULL,
      "batterySn" TEXT NOT NULL,
      "phone" TEXT NOT NULL,
      "paymentStatus" TEXT NOT NULL DEFAULT 'initializing',
      "paymentMethod" TEXT NOT NULL DEFAULT 'wallet',
      "paymentUrl" TEXT,
      "status" TEXT NOT NULL DEFAULT 'awaiting_payment',
      "recordId" TEXT UNIQUE,
      "result" JSONB,
      "batterySoc" INTEGER,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE("userId","requestKey")
    );
  `);
  await prisma.$executeRawUnsafe(`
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
  `);
}

export async function calculateSwapQuote(
  userId: string,
  cabinetId: string,
  rawBatterySn: string,
): Promise<SwapQuoteResult> {
  await ensureSwapTables();
  const batterySn = rawBatterySn.trim().toUpperCase();
  if (batterySn.length < 3) {
    throw new Error('Enter a valid battery serial number.');
  }

  const cabinets = await prisma.$queryRaw<
    { id: string; enabled: boolean; categoryId: number | null; priceKobo: number | null }[]
  >`
    SELECT "id", "enabled", "categoryId", "priceKobo"
    FROM "swap_cabinets"
    WHERE "id" = ${cabinetId}
    LIMIT 1
  `;
  const cabinet = cabinets[0];
  if (!cabinet || !cabinet.enabled) {
    throw new Error('Selected swap station is not available right now.');
  }
  const categoryId = cabinet.categoryId ?? 1;

  // 1. Check verified battery SoC in swap_batteries
  const batteries = await prisma.$queryRaw<
    { serialNumber: string; stateOfCharge: number }[]
  >`
    SELECT "serialNumber", "stateOfCharge"
    FROM "swap_batteries"
    WHERE UPPER("serialNumber") = ${batterySn}
    LIMIT 1
  `;

  let batterySoc: number | null = batteries[0]?.stateOfCharge ?? null;
  let socSource: 'swap_battery' | 'vehicle_telemetry' = 'swap_battery';

  // 2. Fallback to the rider's active assigned bike telemetry if battery serial isn't pre-registered
  if (batterySoc === null) {
    const assignment = await prisma.vehicleAssignment.findFirst({
      where: { riderId: userId, endedAt: null },
      orderBy: { startedAt: 'desc' },
      select: { assetId: true },
    });
    if (assignment) {
      const latestTelemetry = await prisma.vehicleTelemetry.findFirst({
        where: { assetId: assignment.assetId, batteryPercent: { not: null } },
        orderBy: { observedAt: 'desc' },
        select: { batteryPercent: true },
      });
      if (latestTelemetry?.batteryPercent != null) {
        batterySoc = Math.max(0, Math.min(100, Math.round(latestTelemetry.batteryPercent)));
        socSource = 'vehicle_telemetry';
      }
    }
  }

  if (batterySoc === null) {
    throw new Error(
      'Battery serial number not found or has no verified charge reading. Check the label on your battery pack.',
    );
  }

  // 3. Match enabled price tier for this cabinet + SoC
  const tiers = await prisma.$queryRaw<{ priceKobo: number }[]>`
    SELECT "priceKobo"
    FROM "swap_price_tiers"
    WHERE "cabinetId" = ${cabinet.id}
      AND "categoryId" = ${categoryId}
      AND "enabled" = true
      AND "minSoc" <= ${batterySoc}
      AND "maxSoc" >= ${batterySoc}
    ORDER BY "priceKobo" ASC
    LIMIT 1
  `;

  const priceKobo = tiers[0]?.priceKobo ?? cabinet.priceKobo ?? 150000;

  return {
    cabinetId: cabinet.id,
    categoryId,
    batterySn,
    batterySoc,
    priceKobo,
    socSource,
  };
}

export async function getSwapOrderForRider(
  userId: string,
  orderId: string,
): Promise<SwapOrderView | null> {
  const rows = await prisma.$queryRaw<
    {
      id: string;
      paymentStatus: string;
      paymentUrl: string | null;
      status: string;
      amountKobo: number;
      recordId: string | null;
      result: Record<string, unknown> | null;
      createdAt: Date;
      updatedAt: Date;
      cabinetId: string;
      cabinetName: string;
    }[]
  >`
    SELECT s."id", s."paymentStatus", s."paymentUrl", s."status", s."amountKobo",
           s."recordId", s."result", s."createdAt", s."updatedAt", s."cabinetId",
           c."name" AS "cabinetName"
    FROM "swap_purchases" s
    JOIN "swap_cabinets" c ON c."id" = s."cabinetId"
    WHERE s."id" = ${orderId} AND s."userId" = ${userId}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    paymentStatus: row.paymentStatus,
    paymentUrl: row.paymentUrl,
    status: row.status,
    amountKobo: row.amountKobo,
    recordId: row.recordId,
    result: row.result,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    cabinet: { id: row.cabinetId, name: row.cabinetName },
  };
}

export async function findSwapOrderByRequestKey(
  userId: string,
  requestKey: string,
): Promise<SwapOrderView | null> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "swap_purchases"
    WHERE "userId" = ${userId} AND "requestKey" = ${requestKey}
    LIMIT 1
  `;
  if (!rows[0]) return null;
  return getSwapOrderForRider(userId, rows[0].id);
}

export function pickCabinetBays(ports: unknown): { putPort: number; port: number } {
  if (Array.isArray(ports) && ports.length >= 2) {
    const emptyBay = ports.find(
      (p) => p && typeof p === 'object' && (p as { status?: string }).status === 'empty',
    ) as { port?: number } | undefined;
    const chargedBay = ports.find(
      (p) => p && typeof p === 'object' && (p as { status?: string }).status === 'charged',
    ) as { port?: number } | undefined;
    if (emptyBay?.port && chargedBay?.port) {
      return { putPort: emptyBay.port, port: chargedBay.port };
    }
  }
  return { putPort: 2, port: 5 };
}

export function generateSwapRecordId(): string {
  return `SWAP-${randomUUID().slice(0, 8).toUpperCase()}`;
}
