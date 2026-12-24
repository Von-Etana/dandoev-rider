import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { withRoles } from '@/lib/api-handler';
import { fleetRoles, invalid, pageParams } from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

export const GET = withRoles(fleetRoles, async (request) => {
  const { page, size } = pageParams(request);
  const search = request.nextUrl.searchParams.get('search')?.trim() || undefined;
  const statusFilter = request.nextUrl.searchParams.get('status')?.trim() || 'all';

  const baseWhere = {
    role: 'customer' as const,
    ...(search
      ? {
          OR: [
            { firstName: { contains: search, mode: 'insensitive' as const } },
            { lastName: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: search } },
            { email: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };

  const where =
    statusFilter === 'suspended'
      ? { ...baseWhere, customerStatus: 'suspended' as const }
      : statusFilter === 'assigned'
        ? { ...baseWhere, vehicleAssignments: { some: { endedAt: null } } }
        : statusFilter === 'unassigned'
          ? { ...baseWhere, vehicleAssignments: { none: { endedAt: null } } }
          : baseWhere;

  const [users, total, assignments, totalCustomers, assignedCount, suspendedCount] =
    await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * size,
        take: size,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
          customerStatus: true,
          createdAt: true,
        },
      }),
      prisma.user.count({ where }),
      prisma.vehicleAssignment.findMany({
        where: { endedAt: null },
        select: { riderId: true, startedAt: true, asset: { select: { serialNumber: true } } },
      }),
      prisma.user.count({ where: { role: 'customer' } }),
      prisma.vehicleAssignment.count({ where: { endedAt: null } }),
      prisma.user.count({ where: { role: 'customer', customerStatus: 'suspended' } }),
    ]);

  const current = new Map(
    assignments.map((item) => [
      item.riderId,
      { asset: item.asset.serialNumber, startedAt: item.startedAt },
    ]),
  );

  const unassignedCount = Math.max(0, totalCustomers - assignedCount);

  return NextResponse.json({
    data: users.map((user) => ({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`,
      phone: user.phone,
      email: user.email,
      customerStatus: user.customerStatus,
      activeAsset: current.get(user.id)?.asset || null,
      assignedAt: current.get(user.id)?.startedAt || null,
      createdAt: user.createdAt,
    })),
    page,
    size,
    total,
    summary: {
      total: totalCustomers,
      assigned: assignedCount,
      unassigned: unassignedCount,
      suspended: suspendedCount,
      buckets: [
        { label: 'With Bike', count: assignedCount },
        { label: 'Unassigned', count: unassignedCount },
        { label: 'Suspended', count: suspendedCount },
      ],
    },
  });
});

const createRiderSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email(),
  assetId: z.string().uuid().optional().or(z.literal('')),
});

export const POST = withRoles(['super_admin', 'operations_admin'], async (request, ctx) => {
  const parsed = createRiderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalid('Enter valid rider first name, last name, phone, and email.');
  }
  const v = parsed.data;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: v.email.toLowerCase() }, { phone: v.phone }] },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: 'A user with this email or phone number already exists.' },
      { status: 409 },
    );
  }

  const tempPasswordHash = await bcrypt.hash(randomBytes(16).toString('hex'), 10);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          firstName: v.firstName,
          lastName: v.lastName,
          phone: v.phone,
          email: v.email.toLowerCase(),
          passwordHash: tempPasswordHash,
          role: 'customer',
          customerStatus: 'registered',
        },
        select: { id: true, firstName: true, lastName: true, phone: true, email: true, customerStatus: true },
      });

      await tx.wallet.create({
        data: { userId: user.id, mainBalance: 0, lockedSaving: 0 },
      });

      if (v.assetId) {
        const asset = await tx.vehicleAsset.findUnique({
          where: { id: v.assetId },
          select: { id: true, status: true, imei: true },
        });
        const conflict = await tx.vehicleAssignment.findFirst({
          where: { assetId: v.assetId, endedAt: null },
        });
        if (asset && asset.status === 'active' && asset.imei && !conflict) {
          await tx.vehicleAssignment.create({
            data: { assetId: v.assetId, riderId: user.id, startedAt: new Date() },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: ctx.user.sub,
          action: 'fleet_rider_created',
          resource: 'fleet_rider',
          resourceId: user.id,
          details: JSON.stringify({ phone: user.phone, email: user.email, assetId: v.assetId || null }),
        },
      });

      return user;
    });

    return NextResponse.json({ data: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not create rider account.' }, { status: 409 });
  }
});
