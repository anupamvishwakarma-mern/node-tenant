import { createHmac, randomBytes } from 'node:crypto';

/**
 * Phase 3 — PII redaction before anything reaches the LLM (S10).
 *
 * Field strategies (per field, per field-everywhere, or a whole model with 'Model.*'):
 * - mask: the value becomes '[redacted]'. The AI knows a value exists.
 * - hash: the value becomes 'hash:<16 hex>' (HMAC, keyed per gateway AND per tenant). Equal
 *   values give equal hashes inside one tenant, so the AI can still spot duplicates; it never
 *   sees the value, and hashes can't be matched across tenants.
 * - drop: the key is removed from every row. The AI is told the field exists but is withheld.
 *
 * Pattern detection (opt-in, `detectPII`) scans every other string value for common PII in free
 * text and replaces each match with '[redacted:<kind>]'.
 */
export type RedactStrategy = 'mask' | 'hash' | 'drop';
export const REDACT_STRATEGIES: readonly RedactStrategy[] = ['mask', 'hash', 'drop'];

export type PiiPattern = 'email' | 'phone' | 'card' | 'aadhaar' | 'pan' | 'iban' | 'ssn';
export const PII_PATTERNS: readonly PiiPattern[] = ['email', 'card', 'iban', 'aadhaar', 'pan', 'ssn', 'phone'];

/** Luhn checksum, so ordinary long numbers are not taken for card numbers. */
function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

const onlyDigits = (s: string) => s.replace(/\D/g, '');

/** Order matters: more specific patterns run first. Each regex is global and bounded. */
const DETECTORS: Record<PiiPattern, { re: RegExp; ok?: (m: string) => boolean }> = {
  // Also the spelled-out forms: `a [at] b.com`, `a(at)b(dot)com`.
  email: { re: /[A-Za-z0-9._%+-]{1,64}(?:@| ?[[(] ?at ?[\])] ?)[A-Za-z0-9-]{1,63}(?:(?:\.| ?[[(] ?dot ?[\])] ?)[A-Za-z0-9-]{1,63})+/gi },
  card: { re: /(?<![\w-])(?:\d[ -]?){12,18}\d(?![\w-])/g, ok: (m) => luhn(onlyDigits(m)) },
  iban: { re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, ok: (m) => m.replace(/ /g, '').length >= 15 },
  aadhaar: { re: /(?<![\w-])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![\w-])/g },
  pan: { re: /\b[A-Z]{5}\d{4}[A-Z]\b/gi },
  ssn: { re: /\b\d{3}-\d{2}-\d{4}\b/g },
  phone: {
    // Not after `#` or `ORD-`: those are reference numbers.
    re: /(?<![\w+#]|[A-Za-z]-)\+?\(?\d{1,4}\)?(?:[ .-]?\(?\d{2,5}\)?){2,4}(?![\w-])/g,
    ok: (m) => {
      // A date followed by a time is not a phone number.
      if (/^(\d{4}[-.]\d{2}[-.]\d{2}|\d{2}[-.]\d{2}[-.]\d{4})/.test(m)) return false;
      const n = onlyDigits(m).length;
      return n >= 10 && n <= 15;
    },
  },
};

/** Replace PII in free text. Adds each kind found to `found`. */
export function scrubText(text: string, patterns: readonly PiiPattern[], found: Set<PiiPattern>): string {
  let out = text;
  for (const kind of PII_PATTERNS) {
    if (!patterns.includes(kind)) continue;
    const { re, ok } = DETECTORS[kind];
    out = out.replace(re, (m) => {
      if (ok && !ok(m)) return m;
      found.add(kind);
      return `[redacted:${kind}]`;
    });
  }
  return out;
}

/** Keyed hasher for the 'hash' strategy. Separate from the audit hasher (different purpose). */
export function createRedactionHasher(key?: string): (tenantId: string, value: unknown) => string {
  const secret = key ?? randomBytes(32).toString('hex');
  return (tenantId, value) => {
    const text = JSON.stringify([tenantId, value instanceof Date ? value.toISOString() : String(value)]);
    return `hash:${createHmac('sha256', secret).update('tenant-ai:redact').update(text).digest('hex').slice(0, 16)}`;
  };
}

/** Normalize the `detectPII` option. */
export function resolvePatterns(option: boolean | PiiPattern[] | undefined): PiiPattern[] {
  if (!option) return [];
  if (option === true) return [...PII_PATTERNS];
  for (const p of option) {
    if (!PII_PATTERNS.includes(p)) throw new Error(p);
  }
  return [...new Set(option)];
}
