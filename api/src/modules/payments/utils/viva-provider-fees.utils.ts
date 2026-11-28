import { Currency, ProviderFeeCategory } from 'generated/prisma';

// Viva Account Transaction Created (2054) values seen in production. TypeId
// 20 is an actual wallet movement; 32 is a reserve/unreserve of an
// obligation — a hold, not a charge, so it never counts as a fee.
const VIVA_ACCOUNT_TRANSACTION_TYPE_MOVEMENT = 20;

const VIVA_FEE_SUBTYPE_CATEGORY: Record<number, ProviderFeeCategory> = {
  13: ProviderFeeCategory.CARD_COMMISSION, // "Sales Clearance Commission Cards"
  223: ProviderFeeCategory.BILLING_FEE, // "Billing Fee - <plan> (<period>)"
  8: ProviderFeeCategory.TOP_UP_FEE, // "Add to Balance with Card Charge fee"
};

// A 2054 that is Viva taking a fee from the wallet: a real debit that is
// either a known fee subtype or one Viva itself describes as a fee or
// commission (catches fee subtypes not seen yet, e.g. a transfer fee).
export function isVivaFeeDebit(eventData?: Record<string, unknown>): boolean {
  if (!eventData) return false;
  if (eventData.TypeId !== VIVA_ACCOUNT_TRANSACTION_TYPE_MOVEMENT) return false;
  if (typeof eventData.Amount !== 'number' || eventData.Amount >= 0) return false;
  if (typeof eventData.SubTypeId !== 'number') return false;
  if (eventData.SubTypeId in VIVA_FEE_SUBTYPE_CATEGORY) return true;
  return typeof eventData.Description === 'string' && /fee|commission/i.test(eventData.Description);
}

export function vivaFeeCategory(subTypeId: number): ProviderFeeCategory {
  return VIVA_FEE_SUBTYPE_CATEGORY[subTypeId] ?? ProviderFeeCategory.OTHER;
}

// "Billing Fee - Ecommerce Zero (2026-08-31 - 2026-09-29)" → that period.
export function parseVivaBillingPeriod(description: string): { from: Date; to: Date } | null {
  const match = /\((\d{4}-\d{2}-\d{2}) - (\d{4}-\d{2}-\d{2})\)/.exec(description);
  if (!match) return null;
  return { from: new Date(`${match[1]}T00:00:00Z`), to: new Date(`${match[2]}T00:00:00Z`) };
}

const ISO_NUMERIC_CURRENCY: Record<string, Currency> = {
  '978': Currency.EUR,
  '840': Currency.USD,
  '826': Currency.GBP,
  '949': Currency.TRY,
  '643': Currency.RUB,
  '784': Currency.AED,
  '156': Currency.CNY,
};

export function currencyFromIsoNumeric(code: unknown): Currency | null {
  return typeof code === 'string' || typeof code === 'number' ? (ISO_NUMERIC_CURRENCY[String(code)] ?? null) : null;
}
