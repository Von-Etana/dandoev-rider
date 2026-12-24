CREATE UNIQUE INDEX "payment_transactions_provider_providerRef_key"
  ON "payment_transactions"("provider", "providerRef")
  WHERE "providerRef" IS NOT NULL;
