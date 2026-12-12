/**
 * Sensitive-field detection (S5). A field is hidden by default when any WORD of its name
 * (split on camelCase, `_`, `-`, `.`) is a sensitive term, or two neighbouring words form one
 * (`api` + `key`, `private` + `key`). Word matching avoids false hits like `company` (≠ `pan`).
 */
export const SENSITIVE_TERMS: readonly string[] = [
  'password',
  'passwd',
  'token',
  'secret',
  'hash',
  'salt',
  'otp',
  'apikey',
  'authorization',
  'session',
  'cookie',
  'ssn',
  'aadhaar',
  'pan',
  'card',
  'cvv',
  'iban',
  'privatekey',
];

const TERMS = new Set(SENSITIVE_TERMS);

/** `passwordHash` → ['password', 'hash']; `api_key` → ['api', 'key']; `URLToken` → ['url', 'token']. */
export function nameWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s_.\-]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

function matchesTerm(word: string): boolean {
  if (TERMS.has(word)) return true;
  // plural: tokens, cookies, cards, secrets, hashes, sessions
  if (word.endsWith('es') && TERMS.has(word.slice(0, -2))) return true;
  if (word.endsWith('s') && TERMS.has(word.slice(0, -1))) return true;
  return false;
}

export function isSensitiveFieldName(name: string): boolean {
  const words = nameWords(name);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (matchesTerm(w)) return true;
    const next = words[i + 1];
    if (next !== undefined && matchesTerm(w + next)) return true;
  }
  return false;
}
