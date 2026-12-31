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
  'pwd',
  'passcode',
  'pin',
  'dob',
  'birthdate',
  'birthday',
  'dateofbirth',
  'passport',
  'salary',
  'accesskey',
  'secretkey',
  'accountnumber',
  'accountno',
  'bankaccount',
  'routingnumber',
  'mfa',
  'totp',
  'taxid',
  'taxnumber',
  'gstin',
  'nationalid',
  'drivinglicense',
  'driverlicense',
  'recoverycode',
  'backupcode',
  'securityanswer',
  'securityquestion',
];

/** A word ENDING in one of these is sensitive too: `userpassword`, `clientsecret`, `refreshtoken`. */
const SUFFIXES = ['password', 'passwd', 'passcode', 'pwd', 'secret', 'token'];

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
  const singular = word.endsWith('s') ? word.slice(0, -1) : word;
  return SUFFIXES.some((s) => singular.endsWith(s));
}

export function isSensitiveFieldName(name: string): boolean {
  const words = nameWords(name);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const next = words[i + 1];
    if (w === 'pin' && next === 'code') continue; // pinCode is a postal code
    if (matchesTerm(w)) return true;
    if (next !== undefined && matchesTerm(w + next)) return true;
    const third = words[i + 2];
    if (next !== undefined && third !== undefined && TERMS.has(w + next + third)) return true;
  }
  return false;
}
