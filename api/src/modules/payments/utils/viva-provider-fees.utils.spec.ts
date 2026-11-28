import { Currency, ProviderFeeCategory } from 'generated/prisma';
import {
  currencyFromIsoNumeric,
  isVivaFeeDebit,
  parseVivaBillingPeriod,
  vivaFeeCategory,
} from './viva-provider-fees.utils';

// Shapes taken from real production 2054 payloads.
const billingFee = {
  TypeId: 20,
  SubTypeId: 223,
  Amount: -4.99,
  Tag: 'account-plan-sub',
  Description: 'Billing Fee - Ecommerce Zero (2026-08-31 - 2026-09-29)',
};

describe('isVivaFeeDebit', () => {
  it.each([
    ['billing fee', billingFee],
    ['card commission', { TypeId: 20, SubTypeId: 13, Amount: -0.31, Description: 'Sales Clearance Commission Cards' }],
    ['top-up fee', { TypeId: 20, SubTypeId: 8, Amount: -0.3, Description: 'Viva Wallet - Add to Balance with Card Charge fee' }],
    ['unknown subtype described as a fee', { TypeId: 20, SubTypeId: 999, Amount: -0.5, Description: 'Bank Transfer Fee' }],
  ])('accepts a %s', (_label, eventData) => {
    expect(isVivaFeeDebit(eventData)).toBe(true);
  });

  it.each([
    ['reserve obligation (a hold)', { TypeId: 32, SubTypeId: 157, Amount: -2, Description: 'Reserve Obligation - Extra Web Source Fee' }],
    ['unreserve obligation', { TypeId: 32, SubTypeId: 158, Amount: 4.99, Description: 'Unreserve Obligation - Ecommerce Zero' }],
    ['card sale credit', { TypeId: 20, SubTypeId: 83, Amount: 2, Description: 'Sales Clearance Cards' }],
    ['wallet top-up credit', { TypeId: 20, SubTypeId: 22, Amount: 10, Description: 'Add to Balance - Card Charge' }],
    ['unknown debit that is not a fee', { TypeId: 20, SubTypeId: 999, Amount: -3.17, Description: 'Outgoing bank transfer' }],
  ])('rejects a %s', (_label, eventData) => {
    expect(isVivaFeeDebit(eventData)).toBe(false);
  });
});

describe('vivaFeeCategory', () => {
  it('maps known subtypes and falls back to OTHER', () => {
    expect(vivaFeeCategory(13)).toBe(ProviderFeeCategory.CARD_COMMISSION);
    expect(vivaFeeCategory(223)).toBe(ProviderFeeCategory.BILLING_FEE);
    expect(vivaFeeCategory(8)).toBe(ProviderFeeCategory.TOP_UP_FEE);
    expect(vivaFeeCategory(999)).toBe(ProviderFeeCategory.OTHER);
  });
});

describe('parseVivaBillingPeriod', () => {
  it('extracts the billing period from the description', () => {
    expect(parseVivaBillingPeriod(billingFee.Description)).toEqual({
      from: new Date('2026-08-31T00:00:00Z'),
      to: new Date('2026-09-29T00:00:00Z'),
    });
  });

  it('returns null when there is no period', () => {
    expect(parseVivaBillingPeriod('Sales Clearance Commission Cards')).toBeNull();
  });
});

describe('currencyFromIsoNumeric', () => {
  it('maps ISO 4217 numeric codes', () => {
    expect(currencyFromIsoNumeric('978')).toBe(Currency.EUR);
    expect(currencyFromIsoNumeric(826)).toBe(Currency.GBP);
    expect(currencyFromIsoNumeric('000')).toBeNull();
    expect(currencyFromIsoNumeric(undefined)).toBeNull();
  });
});
