-- Persist the provider-backed Mono financial assessment used by credit operations.
CREATE TABLE "mono_financial_assessments" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "loanId" TEXT,
  "provider" TEXT NOT NULL DEFAULT 'mono',
  "monoAccountId" TEXT,
  "verifiedMonthlyInflow" DECIMAL(15,2) NOT NULL,
  "verifiedMonthlyOutflow" DECIMAL(15,2) NOT NULL,
  "netMonthlyCashflow" DECIMAL(15,2) NOT NULL,
  "existingMonthlyDebt" DECIMAL(15,2) NOT NULL,
  "maxAffordableInstallment" DECIMAL(15,2) NOT NULL,
  "dtiRatioPercent" DECIMAL(6,2) NOT NULL,
  "creditScore" INTEGER NOT NULL,
  "riskTier" TEXT NOT NULL,
  "underwritingDecision" TEXT NOT NULL,
  "detectedLenders" JSONB NOT NULL,
  "decisionReasons" JSONB NOT NULL,
  "statementMonthsAnalysed" INTEGER NOT NULL,
  "statementPeriodStart" TEXT,
  "statementPeriodEnd" TEXT,
  "totalCredits" DECIMAL(15,2) NOT NULL,
  "totalDebits" DECIMAL(15,2) NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'mono',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "mono_financial_assessments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mono_financial_assessments_userId_key" ON "mono_financial_assessments"("userId");
CREATE UNIQUE INDEX "mono_financial_assessments_loanId_key" ON "mono_financial_assessments"("loanId");
CREATE INDEX "mono_financial_assessments_underwritingDecision_idx" ON "mono_financial_assessments"("underwritingDecision");
CREATE INDEX "mono_financial_assessments_createdAt_idx" ON "mono_financial_assessments"("createdAt");

ALTER TABLE "mono_financial_assessments" ADD CONSTRAINT "mono_financial_assessments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "mono_financial_assessments" ADD CONSTRAINT "mono_financial_assessments_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
