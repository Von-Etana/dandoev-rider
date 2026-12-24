import { describe, it, expect, vi, beforeEach } from 'vitest';

const { findAssignment, findUser, findReceipt } = vi.hoisted(() => ({
  findAssignment: vi.fn(),
  findUser: vi.fn(),
  findReceipt: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    vehicleAssignment: { findFirst: findAssignment },
    user: { findUnique: findUser },
    receipt: { findFirst: findReceipt },
  },
}));

import { normalizeChassisNumber, resolveRiderByChassis } from '@/lib/chassis-auth';

describe('normalizeChassisNumber', () => {
  it('uppercases and strips whitespace', () => {
    expect(normalizeChassisNumber('  dnd-ch 2026-0001  ')).toBe('DND-CH2026-0001');
  });

  it('extracts chassis from QR URL query params or key-value prefixes', () => {
    expect(
      normalizeChassisNumber('https://dandoev.com/bike?chassis=dnd-ch-0042'),
    ).toBe('DND-CH-0042');
    expect(normalizeChassisNumber('CHASSIS: dnd99001')).toBe('DND99001');
    expect(normalizeChassisNumber('VIN=LBV123456789')).toBe('LBV123456789');
  });

  it('rejects too-short or invalid strings', () => {
    expect(normalizeChassisNumber('')).toBeNull();
    expect(normalizeChassisNumber('AB1')).toBeNull();
    expect(normalizeChassisNumber('BAD!@#$')).toBeNull();
  });
});

describe('resolveRiderByChassis', () => {
  beforeEach(() => {
    findAssignment.mockReset();
    findUser.mockReset();
    findReceipt.mockReset();
  });

  it('resolves active VehicleAssignment first (chassisNumber or serialNumber)', async () => {
    findAssignment.mockResolvedValue({
      assetId: 'asset-1',
      riderId: 'rider-1',
    });
    findUser.mockResolvedValue({
      id: 'rider-1',
      email: 'rider@dandoev.com',
      role: 'customer',
    });

    const result = await resolveRiderByChassis('DND-CH-0001');
    expect(result).toEqual({
      userId: 'rider-1',
      email: 'rider@dandoev.com',
      role: 'customer',
      matchedSource: 'vehicle_assignment',
      assetId: 'asset-1',
    });
    expect(findAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ endedAt: null }),
      }),
    );
    expect(findReceipt).not.toHaveBeenCalled();
  });

  it('falls back to latest issued BikeUnit receipt when no active VehicleAssignment exists', async () => {
    findAssignment.mockResolvedValue(null);
    findReceipt.mockResolvedValue({
      bikeUnitId: 'unit-7',
      user: { id: 'rider-2', email: 'buyer@dandoev.com', role: 'customer' },
    });

    const result = await resolveRiderByChassis('DND-CH-0007');
    expect(result).toEqual({
      userId: 'rider-2',
      email: 'buyer@dandoev.com',
      role: 'customer',
      matchedSource: 'bike_unit_receipt',
      bikeUnitId: 'unit-7',
    });
    expect(findReceipt).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'issued' }),
      }),
    );
  });

  it('returns null when chassis is unknown or unassigned', async () => {
    findAssignment.mockResolvedValue(null);
    findReceipt.mockResolvedValue(null);

    const result = await resolveRiderByChassis('UNKNOWN-9999');
    expect(result).toBeNull();
  });
});
