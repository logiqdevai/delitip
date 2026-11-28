import {
  buildPayoutTransferDescription,
  SEPA_REMITTANCE_MAX_LENGTH,
  toSepaText,
} from './payout-transfer-description.utils';

const payoutId = '74e091d3-af7a-44d1-ada8-92f077dc548e';
const storeId = 'd524f05f-373b-470f-ba9c-502aaa0e8d38';

describe('toSepaText', () => {
  it('transliterates Greek, keeping case and dropping accents', () => {
    expect(toSepaText('Καφέ Ωραία Θέα')).toBe('Kafe Oraia Thea');
  });

  it('handles Greek digraphs by position in the word', () => {
    expect(toSepaText('Μπαρ Λάμπα Ντολμάς Ουζερί Ευρώπη')).toBe('Bar Lamba Dolmas Ouzeri Evropi');
  });

  it('strips Latin accents', () => {
    expect(toSepaText('Café Déjà Vu')).toBe('Cafe Deja Vu');
  });

  it('removes characters outside the SEPA set and collapses whitespace', () => {
    expect(toSepaText('Bar & Grill  #1 ★ "Best"')).toBe('Bar + Grill 1 Best');
  });
});

describe('buildPayoutTransferDescription', () => {
  it('includes the payout id, store name and store id', () => {
    expect(buildPayoutTransferDescription({ payoutId, storeId, storeName: 'Μπαρ Λίμνη' })).toBe(
      `Delitip payout ${payoutId} - Store Bar Limni (${storeId})`,
    );
  });

  it('shortens only the store name to stay within 140 characters, keeping both ids', () => {
    const description = buildPayoutTransferDescription({ payoutId, storeId, storeName: 'A'.repeat(200) });

    expect(description.length).toBeLessThanOrEqual(SEPA_REMITTANCE_MAX_LENGTH);
    expect(description.startsWith(`Delitip payout ${payoutId} - Store A`)).toBe(true);
    expect(description.endsWith(`(${storeId})`)).toBe(true);
  });

  it('still includes the store id when the name sanitizes to nothing', () => {
    expect(buildPayoutTransferDescription({ payoutId, storeId, storeName: '★★★' })).toBe(
      `Delitip payout ${payoutId} - Store (${storeId})`,
    );
  });

  it('falls back to just the payout id when there is no store', () => {
    expect(buildPayoutTransferDescription({ payoutId, storeId: null, storeName: null })).toBe(
      `Delitip payout ${payoutId}`,
    );
  });
});
