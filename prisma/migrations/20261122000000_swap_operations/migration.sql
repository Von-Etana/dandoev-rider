CREATE TABLE "swap_cabinets" (
 "id" TEXT PRIMARY KEY,"deviceCode" TEXT NOT NULL UNIQUE,"name" TEXT NOT NULL,
 "address" TEXT NOT NULL DEFAULT '',"hours" TEXT NOT NULL DEFAULT '',
 "latitude" DOUBLE PRECISION,"longitude" DOUBLE PRECISION,"enabled" BOOLEAN NOT NULL DEFAULT false,
 "categoryId" INTEGER,"priceKobo" INTEGER,"onlineStatus" INTEGER NOT NULL DEFAULT 0,
 "available" INTEGER NOT NULL DEFAULT 0,"ports" JSONB,"syncedAt" TIMESTAMP(3),
 CHECK ("priceKobo" IS NULL OR "priceKobo" > 0)
);
CREATE TABLE "swap_purchases" (
 "id" TEXT PRIMARY KEY,"userId" TEXT NOT NULL,"cabinetId" TEXT NOT NULL REFERENCES "swap_cabinets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "requestKey" TEXT NOT NULL,"amountKobo" INTEGER NOT NULL CHECK ("amountKobo">0),"categoryId" INTEGER NOT NULL,"batterySn" TEXT NOT NULL,"phone" TEXT NOT NULL,
 "paymentStatus" TEXT NOT NULL DEFAULT 'initializing',"paymentUrl" TEXT,"status" TEXT NOT NULL DEFAULT 'awaiting_payment',"recordId" TEXT UNIQUE,"result" JSONB,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE("userId","requestKey")
);
CREATE INDEX "swap_purchases_userId_createdAt_idx" ON "swap_purchases"("userId","createdAt" DESC);
CREATE UNIQUE INDEX "swap_purchases_one_active_per_rider" ON "swap_purchases"("userId") WHERE "status" IN ('awaiting_payment','dispatching','pending','unknown','attention_required');
CREATE TABLE "swap_provider_gates" ("id" TEXT PRIMARY KEY,"availableAt" TIMESTAMP(3) NOT NULL);
ALTER TABLE "swap_cabinets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "swap_purchases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "swap_provider_gates" ENABLE ROW LEVEL SECURITY;
