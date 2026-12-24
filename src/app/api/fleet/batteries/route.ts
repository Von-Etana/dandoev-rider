import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { withRoles } from '@/lib/api-handler';
import { fleetRoles, invalid, pageParams } from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

async function ensureBatteryTable() {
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
    )
  `);
}

export const GET = withRoles(fleetRoles, async (request) => {
  await ensureBatteryTable();
  const { page, size } = pageParams(request);
  const search = request.nextUrl.searchParams.get('search')?.trim() || '';

  const [registered, swapHistory] = await Promise.all([
    prisma.$queryRaw<
      {
        id: string;
        serialNumber: string;
        model: string;
        capacityAh: number;
        voltageV: number;
        stateOfCharge: number;
        cycleCount: number;
        healthStatus: string;
        status: string;
        cabinetId: string | null;
        station: string | null;
        notes: string;
        updatedAt: Date;
      }[]
    >`
      SELECT b."id", b."serialNumber", b."model", b."capacityAh", b."voltageV",
             b."stateOfCharge", b."cycleCount", b."healthStatus", b."status",
             b."cabinetId", c."name" AS "station", b."notes", b."updatedAt"
      FROM "swap_batteries" b
      LEFT JOIN "swap_cabinets" c ON c."id" = b."cabinetId"
      WHERE (${!search} OR b."serialNumber" ILIKE ${'%' + search + '%'} OR b."model" ILIKE ${'%' + search + '%'} OR COALESCE(c."name", '') ILIKE ${'%' + search + '%'})
      ORDER BY b."updatedAt" DESC
    `,
    prisma.$queryRaw<
      {
        batterySn: string;
        cabinet: string;
        userId: string;
        firstName: string;
        lastName: string;
        lastSwap: Date;
      }[]
    >`
      SELECT DISTINCT ON (s."batterySn")
             s."batterySn", c."name" AS "cabinet", s."userId",
             u."firstName", u."lastName", s."updatedAt" AS "lastSwap"
      FROM "swap_purchases" s
      JOIN "swap_cabinets" c ON c."id" = s."cabinetId"
      JOIN "users" u ON u."id" = s."userId"
      WHERE (${!search} OR s."batterySn" ILIKE ${'%' + search + '%'} OR c."name" ILIKE ${'%' + search + '%'} OR u."firstName" ILIKE ${'%' + search + '%'} OR u."lastName" ILIKE ${'%' + search + '%'})
      ORDER BY s."batterySn", s."updatedAt" DESC
    `,
  ]);

  const swapBySerial = new Map(swapHistory.map((item) => [item.batterySn.toUpperCase(), item]));
  const registeredSerials = new Set(registered.map((b) => b.serialNumber.toUpperCase()));

  const merged = [
    ...registered.map((b) => {
      const swap = swapBySerial.get(b.serialNumber.toUpperCase());
      return {
        id: b.id,
        batterySn: b.serialNumber,
        model: b.model,
        capacityAh: b.capacityAh,
        voltageV: b.voltageV,
        stateOfCharge: b.stateOfCharge,
        cycleCount: b.cycleCount,
        healthStatus: b.healthStatus,
        status: b.status,
        cabinetId: b.cabinetId,
        station: b.station ?? swap?.cabinet ?? 'Unassigned',
        riderName: swap ? `${swap.firstName} ${swap.lastName}` : null,
        lastSwap: swap?.lastSwap ?? b.updatedAt,
        notes: b.notes,
        registered: true,
      };
    }),
    ...swapHistory
      .filter((s) => !registeredSerials.has(s.batterySn.toUpperCase()))
      .map((s) => ({
        id: null,
        batterySn: s.batterySn,
        model: 'Unregistered Pack',
        capacityAh: null,
        voltageV: null,
        stateOfCharge: null,
        cycleCount: null,
        healthStatus: 'unknown',
        status: 'swapped',
        cabinetId: null,
        station: s.cabinet,
        riderName: `${s.firstName} ${s.lastName}`,
        lastSwap: s.lastSwap,
        notes: '',
        registered: false,
      })),
  ];

  const total = merged.length;
  const paged = merged.slice((page - 1) * size, page * size);
  const socValues = merged
    .map((b) => b.stateOfCharge)
    .filter((v): v is number => typeof v === 'number');

  const summary = {
    total,
    registered: registered.length,
    inStation: merged.filter((b) => b.status === 'in_station').length,
    charging: merged.filter((b) => b.status === 'charging').length,
    inUse: merged.filter((b) => b.status === 'in_use' || b.status === 'swapped').length,
    maintenance: merged.filter((b) => b.status === 'maintenance' || b.healthStatus === 'warning').length,
    avgSoc: socValues.length
      ? Math.round(socValues.reduce((a, b) => a + b, 0) / socValues.length)
      : null,
    socBuckets: [
      { bucket: 'Full (80–100%)', count: socValues.filter((v) => v >= 80).length },
      { bucket: 'Medium (36–79%)', count: socValues.filter((v) => v >= 36 && v < 80).length },
      { bucket: 'Low (16–35%)', count: socValues.filter((v) => v >= 16 && v < 36).length },
      { bucket: 'Warning (0–15%)', count: socValues.filter((v) => v < 16).length },
    ],
  };

  return NextResponse.json({ data: paged, page, size, total, summary });
});

const createBatterySchema = z.object({
  serialNumber: z.string().trim().min(3).max(80),
  model: z.string().trim().min(2).max(100).default('DandoEv 48V 30Ah'),
  capacityAh: z.number().int().min(5).max(300).default(30),
  voltageV: z.number().int().min(12).max(120).default(48),
  stateOfCharge: z.number().int().min(0).max(100).default(100),
  cycleCount: z.number().int().min(0).max(10000).default(0),
  healthStatus: z.enum(['healthy', 'low', 'warning', 'maintenance']).default('healthy'),
  status: z.enum(['in_station', 'charging', 'in_use', 'maintenance']).default('in_station'),
  cabinetId: z.string().trim().min(1).nullable().default(null),
  notes: z.string().trim().max(500).default(''),
});

export const POST = withRoles(['super_admin', 'operations_admin'], async (request, ctx) => {
  await ensureBatteryTable();
  const parsed = createBatterySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalid('Enter a valid battery serial number, model, capacity, and SoC.');
  }
  const v = parsed.data;
  const id = randomUUID();
  const serial = v.serialNumber.toUpperCase();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO "swap_batteries"
          ("id", "serialNumber", "model", "capacityAh", "voltageV", "stateOfCharge", "cycleCount", "healthStatus", "status", "cabinetId", "notes")
        VALUES
          (${id}, ${serial}, ${v.model}, ${v.capacityAh}, ${v.voltageV}, ${v.stateOfCharge}, ${v.cycleCount}, ${v.healthStatus}, ${v.status}, ${v.cabinetId}, ${v.notes})
      `;
      if (v.cabinetId && v.status === 'in_station') {
        await tx.$executeRaw`
          UPDATE "swap_cabinets" SET "available" = "available" + 1, "updatedAt" = NOW()
          WHERE "id" = ${v.cabinetId}
        `;
      }
      await tx.auditLog.create({
        data: {
          userId: ctx.user.sub,
          action: 'battery_registered',
          resource: 'swap_battery',
          details: JSON.stringify({ id, serialNumber: serial, cabinetId: v.cabinetId, stateOfCharge: v.stateOfCharge }),
        },
      });
    });

    return NextResponse.json({ data: { id, ...v, serialNumber: serial } }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Battery could not be registered. Check that the serial number is unique and station ID is valid.' },
      { status: 409 },
    );
  }
});

const patchBatterySchema = z.object({
  id: z.string().trim().min(1),
  stateOfCharge: z.number().int().min(0).max(100).optional(),
  healthStatus: z.enum(['healthy', 'low', 'warning', 'maintenance']).optional(),
  status: z.enum(['in_station', 'charging', 'in_use', 'maintenance']).optional(),
  cabinetId: z.string().trim().min(1).nullable().optional(),
});

export const PATCH = withRoles(['super_admin', 'operations_admin'], async (request, ctx) => {
  await ensureBatteryTable();
  const parsed = patchBatterySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalid('Enter valid battery update fields.');
  }
  const v = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "swap_batteries"
      SET "stateOfCharge" = COALESCE(${v.stateOfCharge ?? null}, "stateOfCharge"),
          "healthStatus" = COALESCE(${v.healthStatus ?? null}, "healthStatus"),
          "status" = COALESCE(${v.status ?? null}, "status"),
          "cabinetId" = CASE WHEN ${v.cabinetId !== undefined} THEN ${v.cabinetId ?? null} ELSE "cabinetId" END,
          "updatedAt" = NOW()
      WHERE "id" = ${v.id}
    `;
    await tx.auditLog.create({
      data: {
        userId: ctx.user.sub,
        action: 'battery_updated',
        resource: 'swap_battery',
        details: JSON.stringify(v),
      },
    });
  });

  return NextResponse.json({ ok: true });
});
