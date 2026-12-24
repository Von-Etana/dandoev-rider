import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-handler';
import { calculateSwapQuote } from '@/lib/swap-service';
import prisma from '@/lib/prisma';

const quoteSchema = z.object({
  cabinetId: z.string().min(1).max(120),
  batterySn: z.string().trim().min(3).max(80),
});

export const POST = withAuth(async (request: NextRequest, ctx) => {
  const user = await prisma.user.findUnique({
    where: { id: ctx.user.sub },
    select: { role: true },
  });
  if (user?.role !== 'customer') {
    return NextResponse.json({ error: 'Rider account required.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Select a swap cabinet and enter your current battery serial number.' },
      { status: 400 },
    );
  }

  try {
    const quote = await calculateSwapQuote(
      ctx.user.sub,
      parsed.data.cabinetId,
      parsed.data.batterySn,
    );
    return NextResponse.json({ data: quote });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to calculate swap price.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
});
