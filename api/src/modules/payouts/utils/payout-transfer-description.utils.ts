// The description sent with a Viva payout transfer. For bank transfers it
// becomes the SEPA remittance information shown on both Viva's and the
// receiving bank's statement, so it must fit SEPA's rules: at most 140
// characters from the SEPA Latin set (a-z A-Z 0-9 / - ? : ( ) . , ' + space).
// Store names are often Greek, so they're transliterated rather than dropped.

export const SEPA_REMITTANCE_MAX_LENGTH = 140;

const GREEK_TO_LATIN: Record<string, string> = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th',
  ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p',
  ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
};

// Two-letter Greek combinations that read as one sound. `start` applies at
// the beginning of a word (Μπαρ → Bar), `inner` elsewhere (Λάμπα → Lamba).
const GREEK_DIGRAPHS: Record<string, { start: string; inner: string }> = {
  μπ: { start: 'b', inner: 'mb' },
  ντ: { start: 'd', inner: 'nt' },
  γκ: { start: 'g', inner: 'ng' },
  γγ: { start: 'ng', inner: 'ng' },
  ου: { start: 'ou', inner: 'ou' },
  αυ: { start: 'av', inner: 'av' },
  ευ: { start: 'ev', inner: 'ev' },
};

function matchCase(source: string, latin: string): string {
  if (source === source.toLowerCase()) return latin;
  return latin.charAt(0).toUpperCase() + latin.slice(1);
}

function transliterateGreek(value: string): string {
  const chars = Array.from(value);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const pair = (chars[i] + (chars[i + 1] ?? '')).toLowerCase();
    const digraph = GREEK_DIGRAPHS[pair];
    if (digraph) {
      const atWordStart = i === 0 || !/\p{L}/u.test(chars[i - 1]);
      out += matchCase(chars[i], atWordStart ? digraph.start : digraph.inner);
      i++;
      continue;
    }
    const latin = GREEK_TO_LATIN[chars[i].toLowerCase()];
    out += latin ? matchCase(chars[i], latin) : chars[i];
  }
  return out;
}

// Latin-only, SEPA-safe version of free text: accents stripped (this also
// strips Greek tonos/dialytika), Greek transliterated, anything else outside
// the SEPA set removed, whitespace collapsed.
export function toSepaText(value: string): string {
  const transliterated = transliterateGreek(value.normalize('NFD').replace(/\p{M}/gu, ''));

  return transliterated
    .replace(/&/g, '+')
    .replace(/[^a-zA-Z0-9/\-?:().,'+ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// "Delitip payout <payoutId> - Store <name> (<storeId>)". Only the store name
// is ever shortened to fit, so both ids always survive intact for matching
// a bank statement line back to our records.
export function buildPayoutTransferDescription(params: {
  payoutId: string;
  storeId: string | null;
  storeName: string | null;
}): string {
  const head = `Delitip payout ${params.payoutId}`;
  if (!params.storeId) return head.slice(0, SEPA_REMITTANCE_MAX_LENGTH);

  const tail = ` (${params.storeId})`;
  const prefix = ' - Store ';
  const room = SEPA_REMITTANCE_MAX_LENGTH - head.length - prefix.length - tail.length;
  const name = toSepaText(params.storeName ?? '').slice(0, Math.max(room, 0)).trim();

  const description = name ? `${head}${prefix}${name}${tail}` : `${head} - Store${tail}`;
  return description.slice(0, SEPA_REMITTANCE_MAX_LENGTH);
}
