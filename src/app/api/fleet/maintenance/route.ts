import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { withRoles } from '@/lib/api-handler';
import { fleetRoles, invalid, pageParams } from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

export const GET = withRoles(fleetRoles, async (request) => {
  const { page, size } = pageParams(request);
  const search = request.nextUrl.searchParams.get('search')?.trim() || '';
  const statusFilter = request.nextUrl.searchParams.get('status')?.trim() || 'all';

  const statusClause =
    statusFilter === 'all'
      ? ''
      : statusFilter;

  const [data, allStatuses] = await Promise.all([
    prisma.$queryRaw<
      {
        id: string;
        assetId: string;
        serialNumber: string;
        title: string;
        description: string;
        status: string;
        resolution: string | null;
        createdAt: Date;
        source: string;
      }[]
    >`
      SELECT * FROM (
        SELECT m."id", m."assetId", a."serialNumber", m."title", m."description",
               m."status", m."resolution", m."createdAt", 'maintenance_case' AS "source"
        FROM "vehicle_maintenance_cases" m
        JOIN "vehicle_assets" a ON a."id" = m."assetId"
        WHERE (${!search} OR m."title" ILIKE ${'%' + search + '%'} OR a."serialNumber" ILIKE ${'%' + search + '%'})
          AND (${!statusClause} OR m."status" = ${statusClause})
        UNION ALL
        SELECT t."id", t."assetId", a."serialNumber", t."title", t."description",
               t."status", NULL AS "resolution", t."createdAt", 'rider_workflow' AS "source"
        FROM "fleet_tasks" t
        JOIN "vehicle_assets" a ON a."id" = t."assetId"
        WHERE t."kind" = 'maintenance'
          AND (${!search} OR t."title" ILIKE ${'%' + search + '%'} OR a."serialNumber" ILIKE ${'%' + search + '%'})
          AND (${!statusClause} OR t."status" = ${statusClause})
      ) cases
      ORDER BY "createdAt" DESC
      OFFSET ${(page - 1) * size} LIMIT ${size}
    `,
    prisma.$queryRaw<{ status: string; count: bigint }[]>`
      SELECT "status", COUNT(*)::bigint AS "count" FROM (
        SELECT m."status" FROM "vehicle_maintenance_cases" m
        JOIN "vehicle_assets" a ON a."id" = m."assetId"
        WHERE (${!search} OR m."title" ILIKE ${'%' + search + '%'} OR a."serialNumber" ILIKE ${'%' + search + '%'})
        UNION ALL
        SELECT t."status" FROM "fleet_tasks" t
        JOIN "vehicle_assets" a ON a."id" = t."assetId"
        WHERE t."kind" = 'maintenance'
          AND (${!search} OR t."title" ILIKE ${'%' + search + '%'} OR a."serialNumber" ILIKE ${'%' + search + '%'})
      ) s
      GROUP BY "status"
    `,
  ]);

  const countsByStatus = new Map<string, number>();
  let totalAll = 0;
  for (const row of allStatuses) {
    const c = Number(row.count || 0);
    countsByStatus.set(row.status, c);
    totalAll += c;
  }

  const openCount = countsByStatus.get('open') ?? 0;
  const inProgressCount = countsByStatus.get('in_progress') ?? 0;
  const resolvedCount = (countsByStatus.get('resolved') ?? 0) + (countsByStatus.get('completed') ?? 0) + (countsByStatus.get('closed') ?? 0);
  const filteredTotal = statusClause ? (countsByStatus.get(statusClause) ?? 0) : totalAll;

  return NextResponse.json({
    data,
    page,
    size,
    total: filteredTotal,
    summary: {
      total: totalAll,
      open: openCount,
      inProgress: inProgressCount,
      resolved: resolvedCount,
      byStatus: [
        { status: 'Open', count: openCount },
        { status: 'In Progress', count: inProgressCount },
        { status: 'Resolved', count: resolvedCount },
      ],
    },
  });
});

const createMaintenanceSchema = z.object({
  assetId: z.string().uuid(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).default(''),
});

export const POST = withRoles(['super_admin', 'operations_admin'], async (request, ctx) => {
  const parsed = createMaintenanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalid('Select a bike and enter a maintenance title (3+ characters).');
  }
  const v = parsed.data;
  const id = randomUUID();

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO "vehicle_maintenance_cases" ("id", "assetId", "title", "description", "status")
      VALUES (${id}, ${v.assetId}, ${v.title}, ${v.description}, 'open')
    `;
    await tx.auditLog.create({
      data: {
        userId: ctx.user.sub,
        action: 'maintenance_case_created',
        resource: 'vehicle_maintenance_case',
        resourceId: id,
        details: JSON.stringify({ assetId: v.assetId, title: v.title }),
      },
    });
  });

  return NextResponse.json({ data: { id, ...v, status: 'open' } }, { status: 201 });
});

const patchMaintenanceSchema = z.object({
  id: z.string().min(1),
  source: z.enum(['maintenance_case', 'rider_workflow']).default('maintenance_case'),
  status: z.enum(['open', 'in_progress', 'resolved', 'completed']),
  resolution: z.string().trim().max(1000).optional(),
});

export const PATCH = withRoles(['super_admin', 'operations_admin'], async (request, ctx) => {
  const parsed = patchMaintenanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalid('Provide a valid maintenance ID and status.');
  }
  const v = parsed.data;

  await prisma.$transaction(async (tx) => {
    if (v.source === 'rider_workflow') {
      const taskStatus = v.status === 'resolved' ? 'completed' : v.status;
      await tx.$executeRaw`
        UPDATE "fleet_tasks"
        SET "status" = ${taskStatus},
            "updatedAt" = NOW()
        WHERE "id" = ${v.id} AND "kind" = 'maintenance'
      `;
    } else {
      await tx.$executeRaw`
        UPDATE "vehicle_maintenance_cases"
        SET "status" = ${v.status},
            "resolution" = COALESCE(${v.resolution ?? null}, "resolution"),
            "updatedAt" = NOW()
        WHERE "id" = ${v.id}
      `;
    }
    await tx.auditLog.create({
      data: {
        userId: ctx.user.sub,
        action: 'maintenance_case_updated',
        resource: v.source,
        resourceId: v.id,
        details: JSON.stringify({ status: v.status, resolution: v.resolution ?? null }),
      },
    });
  });

  return NextResponse.json({ ok: true });
});
