CREATE TABLE "swap_price_tiers" (
 "id" TEXT PRIMARY KEY,
 "cabinetId" TEXT NOT NULL REFERENCES "swap_cabinets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "categoryId" INTEGER NOT NULL,
 "minSoc" INTEGER NOT NULL CHECK ("minSoc" BETWEEN 0 AND 100),
 "maxSoc" INTEGER NOT NULL CHECK ("maxSoc" BETWEEN 0 AND 100 AND "maxSoc" >= "minSoc"),
 "priceKobo" INTEGER NOT NULL CHECK ("priceKobo" > 0),
 "enabled" BOOLEAN NOT NULL DEFAULT true,
 UNIQUE("cabinetId","categoryId","minSoc","maxSoc")
);
ALTER TABLE "swap_purchases" ADD COLUMN "batterySoc" INTEGER;
CREATE INDEX "swap_price_tiers_cabinetId_categoryId_enabled_idx" ON "swap_price_tiers"("cabinetId","categoryId","enabled");
ALTER TABLE "swap_price_tiers" ENABLE ROW LEVEL SECURITY;
