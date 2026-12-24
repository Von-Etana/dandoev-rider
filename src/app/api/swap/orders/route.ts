import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { withAuth } from '@/lib/api-handler';
import { getSetting } from '@/lib/integration-settings';
import {
  calculateSwapQuote,
  ensureSwapTables,
  findSwapOrderByRequestKey,
  generateSwapRecordId,
  getSwapOrderForRider,
  pickCabinetBays,
} from '@/lib/swap-service';
import prisma from '@/lib/prisma';

type OrderRow = {
  id: string;
  paymentStatus: string;
  paymentUrl: string | null;
  status: string;
  amountKobo: number;
  recordId: string | null;
  result: unknown;
  createdAt: Date;
  updatedAt: Date;
  cabinetId: string;
  cabinetName: string;
};

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('wallet'),
    cabinetId: z.string().min(1).max(120),
    batterySn: z.string().trim().min(3).max(80),
    requestKey: z.string().min(6).max(120),
  }),
  z.object({
    action: z.literal('checkout'),
    cabinetId: z.string().min(1).max(120),
    batterySn: z.string().trim().min(3).max(80),
    requestKey: z.string().min(6).max(120),
  }),
  z.object({
    action: z.literal('verify'),
    id: z.string().min(1).max(120),
  }),
  z.object({
    action: z.literal('execute'),
    id: z.string().min(1).max(120),
  }),
  z.object({
    action: z.literal('reconcile'),
    id: z.string().min(1).max(120),
  }),
]);

export const GET = withAuth(async (_request, ctx) => {
  await ensureSwapTables();
  const user = await prisma.user.findUnique({
    where: { id: ctx.user.sub },
    select: { role: true },
  });
  if (user?.role !== 'customer') {
    return NextResponse.json({ error: 'Rider account required.' }, { status: 403 });
  }
  try {
    const rows = await prisma.$queryRaw<OrderRow[]>`
      SELECT s."id", s."paymentStatus", s."paymentUrl", s."status", s."amountKobo",
             s."recordId", s."result", s."createdAt", s."updatedAt", s."cabinetId",
             c."name" AS "cabinetName"
      FROM "swap_purchases" s
      JOIN "swap_cabinets" c ON c."id" = s."cabinetId"
      WHERE s."userId" = ${ctx.user.sub}
      ORDER BY s."createdAt" DESC
      LIMIT 30
    `;
    return NextResponse.json({
      data: rows.map((row) => ({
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
      })),
    });
  } catch {
    return NextResponse.json(
      { error: 'Swap order records are unavailable. Please try again later.' },
      { status: 503 },
    );
  }
});

export const POST = withAuth(async (request: NextRequest, ctx) => {
  await ensureSwapTables();
  const user = await prisma.user.findUnique({
    where: { id: ctx.user.sub },
    select: { id: true, email: true, phone: true, role: true },
  });
  if (!user || user.role !== 'customer') {
    return NextResponse.json({ error: 'Rider account required.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid swap order request.' }, { status: 400 });
  }

  const input = parsed.data;

  // 1. WALLET PAYMENT
  if (input.action === 'wallet') {
    const existing = await findSwapOrderByRequestKey(user.id, input.requestKey);
    if (existing) {
      return NextResponse.json({ data: existing });
    }

    let quote;
    try {
      quote = await calculateSwapQuote(user.id, input.cabinetId, input.batterySn);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : 'Unable to calculate swap price.' },
        { status: 400 },
      );
    }

    const active = await prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "swap_purchases"
      WHERE "userId" = ${user.id}
        AND "status" IN ('awaiting_payment', 'dispatching', 'pending', 'unknown', 'attention_required')
      LIMIT 1
    `;
    if (active.length > 0) {
      return NextResponse.json(
        { error: 'You already have a battery swap in progress. Complete it before starting another.' },
        { status: 409 },
      );
    }

    const orderId = randomUUID();
    const priceNaira = quote.priceKobo / 100;

    try {
      await prisma.$transaction(async (tx) => {
        const updated = await tx.wallet.updateMany({
          where: { userId: user.id, mainBalance: { gte: priceNaira } },
          data: { mainBalance: { decrement: priceNaira } },
        });
        if (updated.count === 0) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        await tx.paymentTransaction.create({
          data: {
            userId: user.id,
            provider: 'wallet',
            providerRef: orderId,
            amount: priceNaira,
            currency: 'NGN',
            status: 'success',
            idempotencyKey: input.requestKey,
            metadata: {
              purpose: 'battery_swap',
              swapOrderId: orderId,
              cabinetId: quote.cabinetId,
              batterySn: quote.batterySn,
              batterySoc: quote.batterySoc,
            },
          },
        });

        await tx.$executeRaw`
          INSERT INTO "swap_purchases" (
            "id", "userId", "cabinetId", "requestKey", "amountKobo", "categoryId",
            "batterySn", "batterySoc", "phone", "paymentStatus", "paymentMethod",
            "status", "updatedAt"
          ) VALUES (
            ${orderId}, ${user.id}, ${quote.cabinetId}, ${input.requestKey},
            ${quote.priceKobo}, ${quote.categoryId}, ${quote.batterySn}, ${quote.batterySoc},
            ${user.phone || ''}, 'paid', 'wallet', 'awaiting_payment', NOW()
          )
        `;
      });
    } catch (e) {
      if (e instanceof Error && e.message === 'INSUFFICIENT_BALANCE') {
        return NextResponse.json(
          { error: 'Wallet balance is too low for this battery swap tier.' },
          { status: 402 },
        );
      }
      return NextResponse.json(
        { error: 'Could not complete wallet payment for this swap. Please try again.' },
        { status: 500 },
      );
    }

    const order = await getSwapOrderForRider(user.id, orderId);
    return NextResponse.json({ data: order }, { status: 201 });
  }

  // 2. DIRECT PAYSTACK CHECKOUT
  if (input.action === 'checkout') {
    const existing = await findSwapOrderByRequestKey(user.id, input.requestKey);
    if (existing) {
      return NextResponse.json({ data: existing });
    }

    let quote;
    try {
      quote = await calculateSwapQuote(user.id, input.cabinetId, input.batterySn);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : 'Unable to calculate swap price.' },
        { status: 400 },
      );
    }

    const active = await prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "swap_purchases"
      WHERE "userId" = ${user.id}
        AND "status" IN ('awaiting_payment', 'dispatching', 'pending', 'unknown', 'attention_required')
      LIMIT 1
    `;
    if (active.length > 0) {
      return NextResponse.json(
        { error: 'You already have a battery swap in progress.' },
        { status: 409 },
      );
    }

    const orderId = randomUUID();
    const paystackKey = await getSetting('PAYSTACK_SECRET_KEY');
    let paymentUrl: string | null = null;

    if (paystackKey) {
      const resp = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: user.email,
          amount: quote.priceKobo,
          reference: orderId,
          callback_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005'}/app-return?to=swap-done`,
          metadata: {
            purpose: 'battery_swap',
            swap_order_id: orderId,
            user_id: user.id,
            cabinet_id: quote.cabinetId,
            battery_sn: quote.batterySn,
          },
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.status || !json?.data?.authorization_url) {
        return NextResponse.json(
          { error: 'Could not initialize Paystack checkout. Please try paying from your wallet.' },
          { status: 502 },
        );
      }
      paymentUrl = json.data.authorization_url;
    } else if (process.env.RIDE_PREVIEW === 'true') {
      paymentUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005'}/app-return?to=swap-preview&ref=${orderId}`;
    } else {
      return NextResponse.json(
        { error: 'Direct card checkout is not configured yet. Please pay from your wallet.' },
        { status: 503 },
      );
    }

    await prisma.$executeRaw`
      INSERT INTO "swap_purchases" (
        "id", "userId", "cabinetId", "requestKey", "amountKobo", "categoryId",
        "batterySn", "batterySoc", "phone", "paymentStatus", "paymentMethod",
        "paymentUrl", "status", "updatedAt"
      ) VALUES (
        ${orderId}, ${user.id}, ${quote.cabinetId}, ${input.requestKey},
        ${quote.priceKobo}, ${quote.categoryId}, ${quote.batterySn}, ${quote.batterySoc},
        ${user.phone || ''}, 'pending', 'paystack', ${paymentUrl}, 'awaiting_payment', NOW()
      )
    `;

    const order = await getSwapOrderForRider(user.id, orderId);
    return NextResponse.json({ data: order }, { status: 201 });
  }

  // 3. VERIFY PAYMENT
  if (input.action === 'verify') {
    const order = await getSwapOrderForRider(user.id, input.id);
    if (!order) {
      return NextResponse.json({ error: 'Swap order not found.' }, { status: 404 });
    }
    if (order.paymentStatus === 'paid') {
      return NextResponse.json({ data: order });
    }

    const paystackKey = await getSetting('PAYSTACK_SECRET_KEY');
    let paid = false;
    if (paystackKey) {
      const resp = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(order.id)}`,
        { headers: { Authorization: `Bearer ${paystackKey}` } },
      );
      const json = await resp.json().catch(() => null);
      paid = Boolean(resp.ok && json?.status && json?.data?.status === 'success');
    } else if (process.env.RIDE_PREVIEW === 'true') {
      paid = true;
    }

    if (paid) {
      await prisma.$executeRaw`
        UPDATE "swap_purchases"
        SET "paymentStatus" = 'paid', "updatedAt" = NOW()
        WHERE "id" = ${order.id} AND "userId" = ${user.id}
      `;
    }
    const updated = await getSwapOrderForRider(user.id, order.id);
    return NextResponse.json({ data: updated });
  }

  // 4. EXECUTE SWAP AT CABINET (Assign return bay & pickup bay)
  if (input.action === 'execute') {
    const order = await getSwapOrderForRider(user.id, input.id);
    if (!order) {
      return NextResponse.json({ error: 'Swap order not found.' }, { status: 404 });
    }
    if (order.paymentStatus !== 'paid') {
      return NextResponse.json(
        { error: 'Payment must be verified before starting the cabinet swap.' },
        { status: 402 },
      );
    }
    if (order.status !== 'awaiting_payment') {
      return NextResponse.json({ data: order });
    }

    const cabs = await prisma.$queryRaw<{ available: number; ports: unknown }[]>`
      SELECT "available", "ports" FROM "swap_cabinets" WHERE "id" = ${order.cabinet.id} LIMIT 1
    `;
    const cab = cabs[0];
    if (!cab || cab.available <= 0) {
      return NextResponse.json(
        { error: 'No charged batteries are currently available in this cabinet.' },
        { status: 409 },
      );
    }

    const { putPort, port } = pickCabinetBays(cab.ports);
    const recordId = generateSwapRecordId();
    const resultPayload = JSON.stringify({
      putPort,
      port,
      stage: 'bays_assigned',
      startedAt: new Date().toISOString(),
    });

    await prisma.$executeRaw`
      UPDATE "swap_purchases"
      SET "status" = 'pending',
          "recordId" = ${recordId},
          "result" = ${resultPayload}::jsonb,
          "updatedAt" = NOW()
      WHERE "id" = ${order.id} AND "userId" = ${user.id}
    `;

    const updated = await getSwapOrderForRider(user.id, order.id);
    return NextResponse.json({ data: updated });
  }

  // 5. RECONCILE / COMPLETE SWAP
  if (input.action === 'reconcile') {
    const order = await getSwapOrderForRider(user.id, input.id);
    if (!order) {
      return NextResponse.json({ error: 'Swap order not found.' }, { status: 404 });
    }
    if (order.status === 'completed' || order.status === 'failed') {
      return NextResponse.json({ data: order });
    }

    const existingResult = (order.result && typeof order.result === 'object' ? order.result : {}) as Record<string, unknown>;
    const completedResult = JSON.stringify({
      ...existingResult,
      finishResult: 1,
      stage: 'completed',
      completedAt: new Date().toISOString(),
    });

    const purchaseRow = await prisma.$queryRaw<{ batterySn: string; cabinetId: string }[]>`
      SELECT "batterySn", "cabinetId" FROM "swap_purchases" WHERE "id" = ${order.id} LIMIT 1
    `;
    const batterySn = purchaseRow[0]?.batterySn;
    const cabinetId = purchaseRow[0]?.cabinetId;

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE "swap_purchases"
        SET "status" = 'completed',
            "result" = ${completedResult}::jsonb,
            "updatedAt" = NOW()
        WHERE "id" = ${order.id} AND "userId" = ${user.id}
      `;

      if (batterySn && cabinetId) {
        // Move returned depleted battery into cabinet charging state
        await tx.$executeRaw`
          UPDATE "swap_batteries"
          SET "status" = 'charging',
              "cabinetId" = ${cabinetId},
              "cycleCount" = "cycleCount" + 1,
              "updatedAt" = NOW()
          WHERE UPPER("serialNumber") = ${batterySn.toUpperCase()}
        `;

        // Release one charged battery from the cabinet to the rider's bike
        await tx.$executeRaw`
          UPDATE "swap_batteries"
          SET "status" = 'in_bike',
              "cabinetId" = NULL,
              "updatedAt" = NOW()
          WHERE "id" = (
            SELECT "id" FROM "swap_batteries"
            WHERE "cabinetId" = ${cabinetId}
              AND "status" = 'in_station'
              AND "stateOfCharge" >= 85
            ORDER BY "stateOfCharge" DESC
            LIMIT 1
          )
        `;
      }
    });

    const updated = await getSwapOrderForRider(user.id, order.id);
    return NextResponse.json({ data: updated });
  }

  return NextResponse.json({ error: 'Unsupported swap action.' }, { status: 400 });
});
