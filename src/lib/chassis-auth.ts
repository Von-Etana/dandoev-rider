import prisma from '@/lib/prisma';

const CHASSIS_ALLOWED = /^[A-Z0-9-]{4,64}$/;

/**
 * Normalize a bike chassis number entered by a rider or scanned from a
 * QR/barcode sticker:
 *  - Extracts the value if a QR code encodes key=value or URL query params
 *    (e.g. "chassis=DND-CH-001" or "https://.../bike?chassis=DND-CH-001").
 *  - Trims whitespace, collapses internal whitespace, and uppercases.
 */
export function normalizeChassisNumber(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let value = raw.trim();
  if (!value) return null;

  // Support QR payloads like https://.../?chassis=ABC123 or CHASSIS:ABC123
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const fromQuery =
        url.searchParams.get('chassis') ||
        url.searchParams.get('chassisNumber') ||
        url.searchParams.get('serial');
      if (fromQuery) {
        value = fromQuery.trim();
      } else {
        const lastSegment = url.pathname.split('/').filter(Boolean).pop();
        if (lastSegment) value = lastSegment.trim();
      }
    } catch {
      // Keep original string if URL parsing fails
    }
  } else if (/^(chassis|vin|serial)\s*[:=]\s*/i.test(value)) {
    value = value.replace(/^(chassis|vin|serial)\s*[:=]\s*/i, '').trim();
  }

  const normalized = value.replace(/\s+/g, '').toUpperCase();
  if (!CHASSIS_ALLOWED.test(normalized)) return null;
  return normalized;
}

export interface ResolvedChassisRider {
  userId: string;
  email: string;
  role: string;
  matchedSource: 'vehicle_assignment' | 'bike_unit_receipt';
  assetId?: string;
  bikeUnitId?: string;
}

/**
 * Resolve a normalized chassis number to the rider currently authorized for
 * that bike:
 *  1. Priority 1: Active VehicleAssignment (endedAt: null) where
 *     VehicleAsset.chassisNumber or VehicleAsset.serialNumber matches.
 *  2. Priority 2: Latest issued Receipt on a BikeUnit whose chassisNumber matches.
 *
 * Because Priority 1 filters on endedAt: null, reassigning a bike immediately
 * stops the previous rider from signing in with that chassis number.
 */
export async function resolveRiderByChassis(
  chassisNumber: string,
): Promise<ResolvedChassisRider | null> {
  const compact = chassisNumber.replace(/-/g, '');
  const candidates = Array.from(new Set([chassisNumber, compact])).filter(Boolean);

  // Priority 1: Active fleet vehicle assignment
  const activeAssignment = await prisma.vehicleAssignment.findFirst({
    where: {
      endedAt: null,
      asset: {
        OR: candidates.flatMap((candidate) => [
          { chassisNumber: { equals: candidate, mode: 'insensitive' } },
          { serialNumber: { equals: candidate, mode: 'insensitive' } },
        ]),
      },
    },
    orderBy: { startedAt: 'desc' },
    select: {
      assetId: true,
      riderId: true,
    },
  });

  if (activeAssignment?.riderId) {
    const rider = await prisma.user.findUnique({
      where: { id: activeAssignment.riderId },
      select: { id: true, email: true, role: true },
    });
    if (rider?.email) {
      return {
        userId: rider.id,
        email: rider.email,
        role: rider.role,
        matchedSource: 'vehicle_assignment',
        assetId: activeAssignment.assetId,
      };
    }
  }

  // Priority 2: Latest issued receipt linked to BikeUnit.chassisNumber
  const receipt = await prisma.receipt.findFirst({
    where: {
      status: 'issued',
      bikeUnit: {
        OR: candidates.map((candidate) => ({
          chassisNumber: { equals: candidate, mode: 'insensitive' },
        })),
      },
    },
    orderBy: { issuedAt: 'desc' },
    select: {
      bikeUnitId: true,
      user: {
        select: { id: true, email: true, role: true },
      },
    },
  });

  if (receipt?.user?.email) {
    return {
      userId: receipt.user.id,
      email: receipt.user.email,
      role: receipt.user.role,
      matchedSource: 'bike_unit_receipt',
      bikeUnitId: receipt.bikeUnitId ?? undefined,
    };
  }

  return null;
}
