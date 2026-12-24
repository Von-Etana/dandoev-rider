import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { validateRequest } from '@/lib/validate';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limiter';
import { getClientIp } from '@/lib/api-handler';
import { normalizeChassisNumber, resolveRiderByChassis } from '@/lib/chassis-auth';
import { recordSignIn } from '@/lib/sign-in-security';
import { supabaseAdmin } from '@/lib/supabase';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';

const schema = z.object({
  chassisNumber: z.string().min(4).max(120),
  password: z.string().min(1).max(200),
});

const ADMIN_ROLES = ['super_admin', 'finance_admin', 'compliance_officer', 'operations_admin'];
const WRONG = 'That chassis number and password don’t match.';

/**
 * POST /api/auth/chassis-signin   { chassisNumber, password }
 *
 * Sign in with the bike's chassis number and the rider's account password.
 * Resolves the chassis number to the currently assigned rider (active
 * VehicleAssignment or latest issued BikeUnit receipt), verifies the password
 * via a fresh Supabase client, blocks admin roles, and returns an identical
 * 401 error for unknown/unassigned chassis numbers and wrong passwords to
 * prevent enumeration.
 */
export async function POST(req: NextRequest) {
  const requestId = req.headers.get('x-request-id') || crypto.randomUUID();
  const log = logger.child({ requestId, route: 'auth/chassis-signin' });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const validation = validateRequest(schema, body);
  if (!validation.success) {
    return NextResponse.json(
      { error: 'Enter your bike chassis number and password.' },
      { status: 400 },
    );
  }

  const chassisNumber = normalizeChassisNumber(validation.data!.chassisNumber);
  if (!chassisNumber) {
    return NextResponse.json(
      { error: 'Enter a valid bike chassis number (letters, numbers, or hyphens).' },
      { status: 400 },
    );
  }

  const ip = getClientIp(req);
  const [byPair, byChassis] = await Promise.all([
    checkRateLimit(`signin-chassis:${ip}:${chassisNumber}`, RATE_LIMITS.AUTH_SIGNIN),
    checkRateLimit(`signin-chassis-id:${chassisNumber}`, { maxRequests: 10, windowSeconds: 3600 }),
  ]);
  if (!byPair.allowed) return rateLimitResponse(byPair);
  if (!byChassis.allowed) return rateLimitResponse(byChassis);

  try {
    const resolved = await resolveRiderByChassis(chassisNumber);
    if (!resolved) {
      log.warn('Chassis sign-in for unknown or unassigned chassis');
      return NextResponse.json({ error: WRONG }, { status: 401 });
    }

    // Fresh per-request client so no session is ever shared between requests.
    const auth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || '',
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await auth.auth.signInWithPassword({
      email: resolved.email,
      password: validation.data!.password,
    });
    if (error || !data.session) {
      log.warn({ userId: resolved.userId }, 'Chassis sign-in with wrong password');
      return NextResponse.json({ error: WRONG }, { status: 401 });
    }

    if (ADMIN_ROLES.includes(resolved.role)) {
      await supabaseAdmin.auth.admin.signOut(data.session.access_token).catch(() => null);
      return NextResponse.json(
        { error: 'Admin accounts can only sign in on the DandoEV web app.' },
        { status: 403 },
      );
    }

    await prisma.user.update({
      where: { id: resolved.userId },
      data: { lastLoginAt: new Date() },
    });
    await recordSignIn(req, resolved.userId, 'mobile');

    log.info(
      {
        userId: resolved.userId,
        matchedSource: resolved.matchedSource,
        assetId: resolved.assetId,
        bikeUnitId: resolved.bikeUnitId,
      },
      'Signed in with chassis number',
    );
    return NextResponse.json({
      success: true,
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
      email: resolved.email,
      chassisNumber,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error({ error: message }, 'Chassis sign-in error');
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 },
    );
  }
}
