// Gateway behaviour that needs no database: a fake discovery adapter stands in for an ORM.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTenantAI, type TenantAIOptions } from '../gateway.js';
import { TenantAIError } from '../errors.js';
import { isSensitiveFieldName } from '../sensitive.js';
import type { AIModelSource, DiscoveryAdapter, ExecutorResult } from '../types.js';
import { makeTenantSetup, READER, scriptedLLM } from './helpers.js';

interface FakeModel {
  fake: true;
  name: string;
  fields: Record<string, 'string' | 'number' | 'date' | null>;
  run?: () => Promise<ExecutorResult>;
}

const fakeDiscovery: DiscoveryAdapter = {
  name: 'fake',
  matches: (m) => (m as FakeModel)?.fake === true,
  nameOf: (m) => (m as FakeModel).name,
  discover(m): AIModelSource {
    const model = m as FakeModel;
    return {
      entity: {
        name: model.name,
        tenantField: 'tenantId',
        relations: [],
        fields: [{ name: 'tenantId', type: 'string' }, ...Object.entries(model.fields).map(([name, type]) => ({ name, type }))],
      },
      execute: (q, ctx) => (model.run ? model.run() : Promise.resolve({ mode: 'rows', rows: [{ name: `row of ${ctx.tenantId}`, tenantId: ctx.tenantId, secretToken: 'x' }] })),
    };
  },
};

const Note: FakeModel = { fake: true, name: 'Note', fields: { name: 'string', size: 'number', secretToken: 'string', blob: null } };

async function setup(extra: Partial<TenantAIOptions> = {}) {
  const s = await makeTenantSetup();
  const ai = createTenantAI({ tenant: s.tenant, models: [Note], discovery: [fakeDiscovery], ...extra });
  return { ...s, ai, asAcme: <T>(fn: () => Promise<T>) => s.tenant.runAsTenant('acme', fn) };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'no error',
    (e: unknown) => (e instanceof TenantAIError ? e.code : `other: ${String(e)}`),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('sensitive field names (S5)', () => {
  it.each([
    'password', 'passwordHash', 'hashedPassword', 'passwd', 'resetToken', 'refresh_token', 'tokens', 'clientSecret', 'salt',
    'otpCode', 'apiKey', 'api_key', 'APIKey', 'authorization', 'sessionId', 'cookies', 'ssn', 'aadhaarNumber', 'panNumber',
    'cardNumber', 'creditCard', 'cvv', 'iban', 'privateKey', 'private_key', 'profile.password',
    'pwd', 'passcode', 'userpassword', 'refreshtoken', 'clientsecret', 'accessKey', 'pin', 'dob', 'dateOfBirth', 'accountNumber', 'passportNumber', 'salary',
  ])('%s is hidden', (name) => expect(isSensitiveFieldName(name)).toBe(true));

  it.each(['company', 'panel', 'span', 'discarded', 'footprint', 'keyboard', 'name', 'email', 'age', 'status', 'cardinality', 'pinCode', 'secretary', 'accountName', 'pinned', 'shipping'])(
    '%s stays visible',
    (name) => expect(isSensitiveFieldName(name)).toBe(false),
  );
});

describe('startup checks (fail closed)', () => {
  it('refuses to start in production without a read-only connection', async () => {
    const s = await makeTenantSetup();
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => createTenantAI({ tenant: s.tenant, models: [Note], discovery: [fakeDiscovery] })).toThrow(/read-only database user/);
    expect(() => createTenantAI({ tenant: s.tenant, models: [Note], discovery: [fakeDiscovery], readOnlyConnection: true })).not.toThrow();
    const warn = vi.fn();
    createTenantAI({ tenant: s.tenant, models: [Note], discovery: [fakeDiscovery], allowWritableConnection: true, logger: { warn } });
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/can write/));
  });

  it('rejects bad config with clear errors', async () => {
    const s = await makeTenantSetup();
    const base = { tenant: s.tenant, discovery: [fakeDiscovery] };
    expect(() => createTenantAI({ ...base, models: [] })).toThrow(/models: \[...\] is required/);
    expect(() => createTenantAI({ ...base, models: [{}] })).toThrow(/not a Mongoose model or a Prisma delegate/);
    expect(() => createTenantAI({ ...base, models: [Note], hide: ['Note.nope'] })).toThrow(/'Note.nope' does not exist/);
    expect(() => createTenantAI({ ...base, models: [Note], hide: ['nope'] })).toThrow(/not a model or field name/);
    expect(() => createTenantAI({ ...base, models: [Note], redact: ['nope'] })).toThrow(/redact: 'nope'/);
    expect(() => createTenantAI({ ...base, models: [Note], permissions: { Other: 'read' } })).toThrow(/permissions: 'Other'/);
    expect(() => createTenantAI({ ...base, models: [Note], permissions: { Note: 'god' as never } })).toThrow(/must be one of/);
    expect(() => createTenantAI({ ...base, models: [Note], limits: { maxRows: 0 } })).toThrow(/maxRows/);
    expect(() => createTenantAI({ ...base, models: [Note, Note] })).toThrow(/listed twice/);
    expect(() => createTenantAI({ tenant: undefined as never, models: [Note] })).toThrow(/createTenant\(\)/);
  });

  it('preview() lists visible fields, hidden fields and limits', async () => {
    const { ai } = await setup();
    expect(ai.preview()).toBe(
      [
        'tenant-ai preview — what the AI can see',
        '',
        "Note  (needs 'read' permission)",
        '  fields:    name:string, size:number',
        '  relations: (none)',
        '  hidden:    tenantId, secretToken, blob',
        '',
        'limits: maxRows 50, maxJoinDepth 2, maxGroupBy 2, timeout 5000ms, maxFilters 10, maxIterations 5',
        'rate limits: per tenant 120 per 60s, per user 30 per 60s',
        'tool: query_data (read-only). No raw queries. No writes. Tenant comes from the request, never from the AI.',
      ].join('\n'),
    );
  });
});

describe('runtime limits and failures', () => {
  it('output filter drops fields the executor should not have returned', async () => {
    const { ai, asAcme } = await setup();
    const r = await asAcme(() => ai.query({ model: 'Note' }, { user: READER }));
    expect(r).toMatchObject({ mode: 'rows', rows: [{ name: expect.stringMatching(/^row of /) }] });
    expect(JSON.stringify(r)).not.toMatch(/secretToken|tenantId/);
  });

  it('a slow query times out (S7) and is audited', async () => {
    const slow: FakeModel = { ...Note, run: () => new Promise((res) => setTimeout(() => res({ mode: 'count', count: 1 }), 500)) };
    const s = await makeTenantSetup();
    const ai = createTenantAI({ tenant: s.tenant, models: [slow], discovery: [fakeDiscovery], limits: { timeoutMs: 20 } });
    expect(await codeOf(s.tenant.runAsTenant('acme', () => ai.query({ model: 'Note', count: true }, { user: READER })))).toBe('TIMEOUT');
    const [log] = await s.tenant.storage.listAuditLogs(s.acme.id);
    expect(log?.metadata).toMatchObject({ outcome: 'error', code: 'TIMEOUT' });
  });

  it('database errors never leak details (S13)', async () => {
    const broken: FakeModel = { ...Note, run: () => Promise.reject(new Error('connect ECONNREFUSED mongodb://admin:hunter2@db:27017')) };
    const s = await makeTenantSetup();
    const ai = createTenantAI({ tenant: s.tenant, models: [broken], discovery: [fakeDiscovery] });
    const err = await s.tenant.runAsTenant('acme', () => ai.query({ model: 'Note' }, { user: READER })).catch((e: Error) => e);
    expect((err as TenantAIError).code).toBe('EXECUTION_FAILED');
    expect((err as Error).message).not.toMatch(/hunter2|mongodb:|ECONNREFUSED/);
    const logs = await s.tenant.storage.listAuditLogs(s.acme.id);
    expect(JSON.stringify(logs)).not.toMatch(/hunter2/);
  });

  it('per-user and per-tenant rate limits (S7)', async () => {
    const { ai, asAcme } = await setup({ limits: { perUser: { max: 2 }, perTenant: { max: 3 } } });
    const q = (id: string) => codeOf(asAcme(() => ai.query({ model: 'Note' }, { user: { id, permission: 'read' } })));
    expect([await q('a'), await q('a'), await q('a')]).toEqual(['no error', 'no error', 'RATE_LIMITED']);
    // a's refused call did not count against the tenant, so b still gets the third slot
    expect(await q('b')).toBe('no error');
    expect(await q('c')).toBe('RATE_LIMITED'); // tenant budget (3) used up
  });

  it('one user flooding the gateway does not lock out the rest of the tenant', async () => {
    const { ai, asAcme } = await setup(); // defaults: 30 per user, 120 per tenant
    const q = (id: string) => codeOf(asAcme(() => ai.query({ model: 'Note' }, { user: { id, permission: 'read' } })));
    for (let i = 0; i < 125; i++) await q('noisy');
    expect(await q('noisy')).toBe('RATE_LIMITED');
    expect(await q('quiet')).toBe('no error');
  });

  it('long text is scanned before it is cut, so no half address gets through', async () => {
    const long = `${'x'.repeat(985)} john.doe@example.com`;
    const model: FakeModel = { ...Note, run: () => Promise.resolve({ mode: 'rows', rows: [{ name: long }] }) };
    const s = await makeTenantSetup();
    const ai = createTenantAI({ tenant: s.tenant, models: [model], discovery: [fakeDiscovery], detectPII: ['email'] });
    const r = await s.tenant.runAsTenant('acme', () => ai.query({ model: 'Note' }, { user: READER }));
    expect(JSON.stringify(r)).not.toMatch(/john|examp/);
  });

  it('refuses a Prisma client whose data model does not describe relations (Prisma 7)', async () => {
    const delegate: Record<string, unknown> = { $name: 'Order', findMany: () => [], groupBy: () => [] };
    delegate['$parent'] = { _runtimeDataModel: { models: { Order: { fields: [{ name: 'tenantId', kind: 'scalar', type: 'String' }] } } } };
    const s = await makeTenantSetup();
    expect(() => createTenantAI({ tenant: s.tenant, models: [delegate] })).toThrow(/Use Prisma 5 or 6/);
  });

  it('onlyFields is an allow-list; unhide shows a field the name check hid', async () => {
    const Staff: FakeModel = { fake: true, name: 'Staff', fields: { name: 'string', salary: 'number', nickname: 'string' } };
    const s = await makeTenantSetup();
    const base = { tenant: s.tenant, models: [Staff], discovery: [fakeDiscovery] };
    expect(createTenantAI(base).preview()).toContain('hidden:    tenantId, salary');
    expect(createTenantAI({ ...base, unhide: ['Staff.salary'] }).preview()).toContain('fields:    name:string, salary:number, nickname:string');
    expect(createTenantAI({ ...base, onlyFields: { Staff: ['name'] } }).preview()).toContain('hidden:    tenantId, salary, nickname');
    expect(() => createTenantAI({ ...base, onlyFields: { Staff: ['nope'] } })).toThrow(/does not exist/);
    expect(() => createTenantAI({ ...base, rowFilters: { Staff: { deletedAt: null } } })).toThrow(/can't apply row filters/);
  });

  it('no audit = no data (S9)', async () => {
    const { ai, asAcme } = await setup({ audit: () => Promise.reject(new Error('disk full')) });
    expect(await codeOf(asAcme(() => ai.query({ model: 'Note' }, { user: READER })))).toBe('AUDIT_FAILED');
  });

  it('ask(): stops after maxIterations; plan errors go back to the AI; fatal errors stop', async () => {
    const { ai, asAcme } = await setup({ limits: { maxIterations: 2 } });
    const loop = scriptedLLM([
      { toolCalls: [{ id: '1', name: 'query_data', arguments: { model: 'Nope' } }] },
      { toolCalls: [{ id: '2', name: 'query_data', arguments: '{not json' }] },
    ]);
    expect(await codeOf(asAcme(() => ai.ask('q', { llm: loop.llm, user: READER })))).toBe('MAX_ITERATIONS');
    const toolMsgs = loop.calls[1]!.messages.filter((m) => m.role === 'tool');
    expect(toolMsgs[0]!.content).toMatch(/Unknown model 'Nope'/);

    const guarded = (await setup({ permissions: { Note: 'admin' } })).ai;
    const denied = scriptedLLM([{ toolCalls: [{ id: '1', name: 'query_data', arguments: { model: 'Note' } }] }]);
    // a forbidden model goes back to the AI as an error; it can answer from something else
    expect(await asAcme(() => guarded.ask('q', { llm: denied.llm, user: READER }))).toBe('done');
    expect(denied.calls[1]!.messages.find((m) => m.role === 'tool')!.content).toMatch(/don't have 'admin' access/);
    expect(await codeOf(asAcme(() => ai.ask('q', { llm: denied.llm, user: undefined as never })))).toBe('NO_USER');
    expect(await codeOf(asAcme(() => ai.ask('', { llm: denied.llm, user: READER })))).toBe('INVALID_PLAN');
  });

  it('the LLM cannot change the tool list it receives', async () => {
    const { ai, asAcme } = await setup();
    const seen: string[] = [];
    await asAcme(() =>
      ai.ask('q', {
        user: READER,
        llm: async ({ tools }) => {
          seen.push(JSON.stringify(tools));
          tools.push({ name: 'raw_sql', description: 'x', parameters: {} }); // mutate our copy
          return seen.length === 1 ? { toolCalls: [{ id: '1', name: 'query_data', arguments: { model: 'Note' } }] } : { text: 'ok' };
        },
      }),
    );
    expect(seen[0]).toBe(seen[1]);
    expect(ai.tools().map((t) => t.name)).toEqual(['query_data']);
  });
});
