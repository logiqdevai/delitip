-- CreateEnum
CREATE TYPE "ProviderFeeCategory" AS ENUM ('CARD_COMMISSION', 'BILLING_FEE', 'TOP_UP_FEE', 'OTHER');

-- AlterTable
ALTER TABLE "payouts" ADD COLUMN     "provider_fee" INTEGER;

-- CreateTable
CREATE TABLE "provider_fees" (
    "id" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL DEFAULT 'VIVA',
    "provider_transaction_id" TEXT NOT NULL,
    "parent_transaction_id" TEXT,
    "category" "ProviderFeeCategory" NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" "Currency",
    "description" TEXT NOT NULL,
    "tag" TEXT,
    "sub_type_id" INTEGER NOT NULL,
    "period_from" DATE,
    "period_to" DATE,
    "charged_at" TIMESTAMP(3) NOT NULL,
    "webhook_event_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_fees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "provider_fees_provider_transaction_id_key" ON "provider_fees"("provider_transaction_id");

-- CreateIndex
CREATE INDEX "provider_fees_charged_at_idx" ON "provider_fees"("charged_at");

-- CreateIndex
CREATE INDEX "provider_fees_category_idx" ON "provider_fees"("category");

-- Backfill: transfer fees of payouts already sent, from their stored 768
-- (Command Bank Transfer Created) webhook. `Fee` is in major units.
UPDATE "payouts" p
SET "provider_fee" = ROUND((w."payload"->'EventData'->>'Fee')::numeric * 100)::int
FROM "webhook_events" w
WHERE w."event_type_id" = 768
  AND p."provider_fee" IS NULL
  AND w."payload"->'EventData'->>'Fee' IS NOT NULL
  AND p."provider_transfer_id" IN (w."payload"->'EventData'->>'CommandId', w."payload"->'EventData'->>'BankCommandId');

-- Backfill: provider fees from already-stored 2054 (Account Transaction
-- Created) webhooks. Same rule as PaymentWebhooksService: a real wallet
-- debit (TypeId 20, negative Amount) that is a known fee subtype or that
-- Viva describes as a fee/commission. Reserve/unreserve obligations
-- (TypeId 32) are holds, not charges, and are skipped.
INSERT INTO "provider_fees" (
    "id", "provider", "provider_transaction_id", "parent_transaction_id", "category", "amount", "currency",
    "description", "tag", "sub_type_id", "period_from", "period_to", "charged_at", "webhook_event_id"
)
SELECT
    gen_random_uuid()::text,
    'VIVA',
    d->>'WalletTransactionId',
    d->>'ParentId',
    (CASE (d->>'SubTypeId')::int
        WHEN 13 THEN 'CARD_COMMISSION'
        WHEN 223 THEN 'BILLING_FEE'
        WHEN 8 THEN 'TOP_UP_FEE'
        ELSE 'OTHER'
    END)::"ProviderFeeCategory",
    ROUND(ABS((d->>'Amount')::numeric) * 100)::int,
    (CASE d->>'CurrencyCode'
        WHEN '978' THEN 'EUR'
        WHEN '840' THEN 'USD'
        WHEN '826' THEN 'GBP'
        WHEN '949' THEN 'TRY'
        WHEN '643' THEN 'RUB'
        WHEN '784' THEN 'AED'
        WHEN '156' THEN 'CNY'
    END)::"Currency",
    d->>'Description',
    d->>'Tag',
    (d->>'SubTypeId')::int,
    (substring(d->>'Description' from '\((\d{4}-\d{2}-\d{2}) - \d{4}-\d{2}-\d{2}\)'))::date,
    (substring(d->>'Description' from '\(\d{4}-\d{2}-\d{2} - (\d{4}-\d{2}-\d{2})\)'))::date,
    w."created_at",
    w."id"
FROM "webhook_events" w
CROSS JOIN LATERAL (SELECT w."payload"->'EventData' AS d) e
WHERE w."event_type_id" = 2054
  AND (d->>'TypeId')::int = 20
  AND (d->>'Amount')::numeric < 0
  AND d->>'WalletTransactionId' IS NOT NULL
  AND (
    (d->>'SubTypeId')::int IN (8, 13, 223)
    OR d->>'Description' ~* '(fee|commission)'
  )
ON CONFLICT ("provider_transaction_id") DO NOTHING;
