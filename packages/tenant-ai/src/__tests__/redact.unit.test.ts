import { describe, expect, it } from 'vitest';
import { createRedactionHasher, PII_PATTERNS, scrubText, type PiiPattern } from '../redact.js';

const scrub = (s: string, p: readonly PiiPattern[] = PII_PATTERNS) => {
  const found = new Set<PiiPattern>();
  return { out: scrubText(s, p, found), found: [...found].sort() };
};

describe('PII pattern detection', () => {
  it('finds each kind', () => {
    expect(scrub('mail a.b+c@mail.example.co.in now').out).toBe('mail [redacted:email] now');
    expect(scrub('call +91 98765 43210 or (415) 555-0132').found).toEqual(['phone']);
    expect(scrub('card 4111-1111-1111-1111').out).toBe('card [redacted:card]');
    expect(scrub('PAN ABCDE1234F').out).toBe('PAN [redacted:pan]');
    expect(scrub('Aadhaar 2345 6789 0123').out).toBe('Aadhaar [redacted:aadhaar]');
    expect(scrub('IBAN GB82 WEST 1234 5698 7654 32').out).toBe('IBAN [redacted:iban]');
    expect(scrub('SSN 078-05-1120').out).toBe('SSN [redacted:ssn]');
  });

  it('leaves ordinary numbers and dates alone', () => {
    for (const s of ['order 12345 shipped', 'on 2026-01-10 at 10:30', 'total 1,250.00', 'v1.2.3', 'qty 4111']) {
      expect(scrub(s).out).toBe(s);
    }
    // 16 digits that fail Luhn are not a card
    expect(scrub('ref 1234 5678 9012 3456').found).not.toContain('card');
  });

  it('only runs the chosen patterns', () => {
    expect(scrub('x@y.example +91 98765 43210', ['email']).out).toBe('[redacted:email] +91 98765 43210');
  });
});

describe('hash strategy', () => {
  it('is stable per tenant, different across tenants and keys, and never the value', () => {
    const h = createRedactionHasher('k1');
    expect(h('t1', 'a@b.example')).toBe(h('t1', 'a@b.example'));
    expect(h('t1', 'a@b.example')).not.toBe(h('t2', 'a@b.example'));
    expect(h('t1', 'a@b.example')).not.toBe(createRedactionHasher('k2')('t1', 'a@b.example'));
    expect(h('t1', 'a@b.example')).toMatch(/^hash:[0-9a-f]{16}$/);
  });
});

describe('accuracy', () => {
  const run = (text: string) => scrubText(text, ['email', 'pan', 'phone'], new Set());
  it('catches spelled-out emails and lowercase PANs', () => {
    expect(run('write to a [at] b.com or c(at)d(dot)in')).not.toMatch(/b\.com|d\(dot/);
    expect(run('pan abcde1234f')).toContain('[redacted:pan]');
  });
  it('leaves order numbers and date-times alone', () => {
    for (const text of ['ORD-2026-000123456', 'invoice #1234567890', 'at 2026-12-30 14:30', 'at 30-12-2026 14:30']) expect(run(text)).toBe(text);
    expect(run('call +91 98765 43210')).toContain('[redacted:phone]');
  });
});
