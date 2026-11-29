import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PermissionEngine, isShareExpired } from '../permissions.js';
import { createInMemoryStorage } from './in-memory-storage.js';

describe('PermissionEngine', () => {
  it('satisfies: owner satisfies all', () => {
    expect(PermissionEngine.satisfies('owner', 'read')).toBe(true);
    expect(PermissionEngine.satisfies('owner', 'write')).toBe(true);
    expect(PermissionEngine.satisfies('owner', 'admin')).toBe(true);
    expect(PermissionEngine.satisfies('owner', 'owner')).toBe(true);
  });

  it('satisfies: read does not satisfy write', () => {
    expect(PermissionEngine.satisfies('read', 'write')).toBe(false);
  });

  it('satisfies: admin satisfies write and read but not owner', () => {
    expect(PermissionEngine.satisfies('admin', 'write')).toBe(true);
    expect(PermissionEngine.satisfies('admin', 'owner')).toBe(false);
  });

  it('canAccess returns true when share exists with sufficient permission', async () => {
    const storage = createInMemoryStorage();
    const owner = await storage.createTenant({ name: 'O', slug: 'o', strategy: 'tenantId', status: 'active', config: {} });
    const target = await storage.createTenant({ name: 'T', slug: 't', strategy: 'tenantId', status: 'active', config: {} });

    await storage.createResourceShare({
      resourceType: 'doc',
      resourceId: 'doc-1',
      ownerTenantId: owner.id,
      targetTenantId: target.id,
      permission: 'write',
    });

    const canWrite = await PermissionEngine.canAccess(storage, {
      tenantId: target.id,
      resourceType: 'doc',
      resourceId: 'doc-1',
      required: 'write',
    });
    expect(canWrite).toBe(true);

    const canAdmin = await PermissionEngine.canAccess(storage, {
      tenantId: target.id,
      resourceType: 'doc',
      resourceId: 'doc-1',
      required: 'admin',
    });
    expect(canAdmin).toBe(false);
  });
});

describe('PermissionEngine.canAccess — share expiry (expiresAt)', () => {
  const NOW = new Date('2026-06-15T12:00:00Z');

  async function setup(shares: Array<{ permission: 'read' | 'write'; expiresAt?: Date | string }>) {
    const storage = createInMemoryStorage();
    const owner = await storage.createTenant({ name: 'O', slug: 'o', strategy: 'tenantId', status: 'active', config: {} });
    const target = await storage.createTenant({ name: 'T', slug: 't', strategy: 'tenantId', status: 'active', config: {} });
    for (const s of shares) {
      await storage.createResourceShare({
        resourceType: 'report',
        resourceId: 'r1',
        ownerTenantId: owner.id,
        targetTenantId: target.id,
        permission: s.permission,
        expiresAt: s.expiresAt as Date | undefined,
      });
    }
    const check = (tenantId: string, required: 'read' | 'write') =>
      PermissionEngine.canAccess(storage, { tenantId, resourceType: 'report', resourceId: 'r1', required });
    return { owner, target, check };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('denies access through an expired share', async () => {
    const { target, check } = await setup([{ permission: 'read', expiresAt: new Date('2026-06-15T11:59:59Z') }]);
    expect(await check(target.id, 'read')).toBe(false);
  });

  it('treats a share as expired exactly at expiresAt', async () => {
    const { target, check } = await setup([{ permission: 'read', expiresAt: NOW }]);
    expect(await check(target.id, 'read')).toBe(false);
  });

  it('allows access through a share that has not expired yet', async () => {
    const { target, check } = await setup([{ permission: 'read', expiresAt: new Date('2026-06-15T12:00:01Z') }]);
    expect(await check(target.id, 'read')).toBe(true);
  });

  it('a share without expiresAt never expires', async () => {
    const { target, check } = await setup([{ permission: 'read' }]);
    vi.setSystemTime(new Date('2099-01-01T00:00:00Z'));
    expect(await check(target.id, 'read')).toBe(true);
  });

  it('access ends when time passes expiresAt', async () => {
    const { target, check } = await setup([{ permission: 'read', expiresAt: new Date('2026-06-16T00:00:00Z') }]);
    expect(await check(target.id, 'read')).toBe(true);
    vi.setSystemTime(new Date('2026-06-16T00:00:00Z'));
    expect(await check(target.id, 'read')).toBe(false);
  });

  it('ignores an expired higher share but keeps a valid lower one', async () => {
    const { target, check } = await setup([
      { permission: 'write', expiresAt: new Date('2026-01-01T00:00:00Z') },
      { permission: 'read', expiresAt: new Date('2027-01-01T00:00:00Z') },
    ]);
    expect(await check(target.id, 'read')).toBe(true);
    expect(await check(target.id, 'write')).toBe(false);
  });

  it('accepts expiresAt stored as an ISO string (e.g. from JSON)', async () => {
    const past = await setup([{ permission: 'read', expiresAt: '2026-06-01T00:00:00Z' }]);
    expect(await past.check(past.target.id, 'read')).toBe(false);
    const future = await setup([{ permission: 'read', expiresAt: '2026-07-01T00:00:00Z' }]);
    expect(await future.check(future.target.id, 'read')).toBe(true);
  });

  it('fails closed on an unreadable expiresAt', async () => {
    const { target, check } = await setup([{ permission: 'read', expiresAt: 'not-a-date' }]);
    expect(await check(target.id, 'read')).toBe(false);
  });

  it('expiry of a share does not remove the owner\'s access', async () => {
    const { owner, check } = await setup([{ permission: 'read', expiresAt: new Date('2026-01-01T00:00:00Z') }]);
    expect(await check(owner.id, 'write')).toBe(true);
  });
});

describe('isShareExpired', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  it.each([
    [undefined, false],
    [null, false],
    [new Date('2026-06-15T12:00:01Z'), false],
    [new Date('2026-06-15T12:00:00Z'), true],
    [new Date('2026-06-15T11:59:59Z'), true],
    ['2027-01-01T00:00:00Z', false],
    ['2020-01-01T00:00:00Z', true],
    ['garbage', true],
  ])('expiresAt %j → expired %s', (expiresAt, expected) => {
    expect(isShareExpired({ expiresAt: expiresAt as Date | undefined }, now)).toBe(expected);
  });
});
