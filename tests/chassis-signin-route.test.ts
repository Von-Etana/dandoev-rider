import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const {
  checkRateLimit,
  resolveRiderByChassis,
  signInWithPassword,
  adminSignOut,
  userUpdate,
  recordSignIn,
} = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  resolveRiderByChassis: vi.fn(),
  signInWithPassword: vi.fn(),
  adminSignOut: vi.fn(),
  userUpdate: vi.fn(),
  recordSignIn: vi.fn(),
}));

vi.mock('@/lib/rate-limiter', () => ({
  RATE_LIMITS: { AUTH_SIGNIN: { maxRequests: 5, windowSeconds: 900 } },
  checkRateLimit,
  rateLimitResponse: vi.fn(() => new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 })),
}));

vi.mock('@/lib/chassis-auth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/chassis-auth')>('@/lib/chassis-auth');
  return {
    ...actual,
    resolveRiderByChassis,
  };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { signInWithPassword },
  }),
}));

vi.mock('@/lib/supabase', () => ({
  supabaseAdmin: { auth: { admin: { signOut: adminSignOut } } },
}));

vi.mock('@/lib/prisma', () => ({
  default: { user: { update: userUpdate } },
}));

vi.mock('@/lib/sign-in-security', () => ({
  recordSignIn,
}));

import { POST } from '@/app/api/auth/chassis-signin/route';

function makeReq(body: unknown) {
  return new NextRequest('http://localhost:3005/api/auth/chassis-signin', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/auth/chassis-signin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRateLimit.mockResolvedValue({ allowed: true });
    adminSignOut.mockResolvedValue({});
    userUpdate.mockResolvedValue({});
    recordSignIn.mockResolvedValue(undefined);
  });

  it('returns identical 401 for unknown chassis and wrong password (anti-enumeration)', async () => {
    resolveRiderByChassis.mockResolvedValueOnce(null);
    const unknownRes = await POST(makeReq({ chassisNumber: 'DND-CH-9999', password: 'secret' }));
    const unknownJson = await unknownRes.json();

    resolveRiderByChassis.mockResolvedValueOnce({
      userId: 'u1',
      email: 'rider@dandoev.com',
      role: 'customer',
      matchedSource: 'vehicle_assignment',
      assetId: 'a1',
    });
    signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error: { message: 'Invalid' } });
    const wrongPwRes = await POST(makeReq({ chassisNumber: 'DND-CH-0001', password: 'wrong' }));
    const wrongPwJson = await wrongPwRes.json();

    expect(unknownRes.status).toBe(401);
    expect(wrongPwRes.status).toBe(401);
    expect(unknownJson.error).toBe(wrongPwJson.error);
  });

  it('blocks admin roles with 403 and revokes the Supabase session', async () => {
    resolveRiderByChassis.mockResolvedValueOnce({
      userId: 'admin-1',
      email: 'ops@dandoev.com',
      role: 'operations_admin',
      matchedSource: 'vehicle_assignment',
      assetId: 'a1',
    });
    signInWithPassword.mockResolvedValueOnce({
      data: { session: { access_token: 'tok', refresh_token: 'ref' } },
      error: null,
    });

    const res = await POST(makeReq({ chassisNumber: 'dnd-ch-0001', password: 'correct' }));
    expect(res.status).toBe(403);
    expect(adminSignOut).toHaveBeenCalledWith('tok');
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('returns 200 with session tokens for a valid assigned rider', async () => {
    resolveRiderByChassis.mockResolvedValueOnce({
      userId: 'rider-1',
      email: 'rider@dandoev.com',
      role: 'customer',
      matchedSource: 'vehicle_assignment',
      assetId: 'a1',
    });
    signInWithPassword.mockResolvedValueOnce({
      data: { session: { access_token: 'access-123', refresh_token: 'refresh-456' } },
      error: null,
    });

    const res = await POST(makeReq({ chassisNumber: '  dnd-ch-0001 ', password: 'correct' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({
      success: true,
      session: { access_token: 'access-123', refresh_token: 'refresh-456' },
      email: 'rider@dandoev.com',
      chassisNumber: 'DND-CH-0001',
    });
    expect(userUpdate).toHaveBeenCalledTimes(1);
    expect(recordSignIn).toHaveBeenCalledWith(expect.anything(), 'rider-1', 'mobile');
  });
});
