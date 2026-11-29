import { createHash } from 'crypto';

const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

// Meta requires trimmed + lowercased before hashing.
export const hashEmail = (email?: string): string | undefined => {
  const normalized = email?.trim().toLowerCase();
  return normalized ? sha256(normalized) : undefined;
};

// Digits only, country code included (e.g. "+30 691 234 5678" -> "306912345678").
export const hashPhone = (phone?: string): string | undefined => {
  const digits = phone?.replace(/\D/g, '');
  return digits ? sha256(digits) : undefined;
};

export const hashExternalId = (id?: string): string | undefined => {
  const normalized = id?.trim().toLowerCase();
  return normalized ? sha256(normalized) : undefined;
};
