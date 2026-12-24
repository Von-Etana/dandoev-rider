import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withRoles } from '@/lib/api-handler';
import { invalid } from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

const patchStationSchema = z.object({
  enabled: z.boolean().optional(),
  onlineStatus: z.number().int().min(0).max(1).optional(),
  available: z.number().int().min(0).max(100).optional(),
  hours: z.string().trim().max(120).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});

export const PATCH = withRoles(['super_admin', 'operations_admin'], async (request, ctx) => {
  const id = request.nextUrl.pathname.split('/').pop();
  if (!id) return invalid('Station ID is required.');
  const parsed = patchStationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid('Invalid station update payload.');
  const v = parsed.data;

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "swap_cabinets"
      SET "enabled" = COALESCE(${v.enabled ?? null}, "enabled"),
          "onlineStatus" = COALESCE(${v.onlineStatus ?? null}, "onlineStatus"),
          "available" = COALESCE(${v.available ?? null}, "available"),
          "hours" = COALESCE(${v.hours ?? null}, "hours"),
          "latitude" = CASE WHEN ${v.latitude !== undefined} THEN ${v.latitude ?? null} ELSE "latitude" END,
          "longitude" = CASE WHEN ${v.longitude !== undefined} THEN ${v.longitude ?? null} ELSE "longitude" END,
          "updatedAt" = NOW()
      WHERE "id" = ${id}
    `;
    await tx.auditLog.create({
      data: {
        userId: ctx.user.sub,
        action: 'swap_station_updated',
        resource: 'swap_cabinet',
        details: JSON.stringify({ id, ...v }),
      },
    });
  });

  return NextResponse.json({ ok: true });
});
