/**
 * org-admin.js on a REAL MongoDB: an organization admin switches between the
 * tenants of ONE organization, over HTTP, with the cookie the route sets.
 * Needs TENANT_TEST_MONGO_URI.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import express from 'express';
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '@node-tenant/tenant-mongodb';
import { orgAdminRoutes } from '../org-admin.js';

const MONGO = process.env.TENANT_TEST_MONGO_URI;
const DB = `nt_org_admin_${process.pid}`;

describe.skipIf(!MONGO)('org-admin.js — switching on MongoDB', () => {
  let tenant, server, port, orgA, orgB, a1, a2, b1;
  const admins = new Set();

  // Test login: "Authorization: Bearer <user id>". Use YOUR real auth in an app.
  const authenticate = (req, res, next) => {
    const user = (req.headers.authorization ?? '').replace('Bearer ', '');
    if (!user) return res.status(401).json({ error: 'Sign in' });
    req.user = { id: user };
    next();
  };

  const call = (method, path, user, { cookie, headers = {} } = {}) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1', port, path, method,
          headers: { authorization: `Bearer ${user}`, ...(cookie ? { cookie: `tenant_switch=${cookie}` } : {}), ...headers },
        },
        (res) => {
          let out = '';
          res.on('data', (c) => (out += c));
          res.on('end', () => {
            const set = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('tenant_switch='));
            resolve({ status: res.statusCode, body: JSON.parse(out), cookie: set?.split(';')[0].slice('tenant_switch='.length), setCookie: set });
          });
        },
      );
      req.on('error', reject);
      req.end();
    });

  beforeAll(async () => {
    const uri = new URL(MONGO);
    uri.pathname = `/${DB}`;
    tenant = createTenant({
      adapter: createMongoAdapter({ connection: uri.toString() }),
      orgAccess: {
        getRole: async (userId, orgId) => (admins.has(`${userId}@${orgId}`) ? 'orgAdmin' : null),
        secret: 'org-admin-example-secret-0123456789',
      },
    });
    orgA = await tenant.manager.createOrganization({ name: 'Acme Group', slug: 'acme_group' });
    orgB = await tenant.manager.createOrganization({ name: 'Beta Group', slug: 'beta_group' });
    a1 = await tenant.addTenant({ name: 'Acme India', slug: 'acme_india', organizationId: orgA.id });
    a2 = await tenant.addTenant({ name: 'Acme USA', slug: 'acme_usa', organizationId: orgA.id });
    b1 = await tenant.addTenant({ name: 'Beta Shop', slug: 'beta_shop', organizationId: orgB.id });
    admins.add(`alice@${orgA.id}`);
    for (const [slug, item] of [['acme_india', 'chai'], ['acme_usa', 'coffee'], ['beta_shop', 'secret']]) {
      await tenant.runAsTenant(slug, () => tenant.db('orders').insert({ item }));
    }
    const app = express();
    app.use('/admin', orgAdminRoutes(tenant, authenticate));
    server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    port = server.address().port;
  });

  afterAll(async () => {
    server?.close();
    await tenant?.close();
    const client = await new MongoClient(MONGO).connect();
    await client.db(DB).dropDatabase();
    await client.close();
  });

  it('lists, switches and reads only the switched tenant', async () => {
    const mine = await call('GET', '/admin/my-tenants', 'alice');
    expect(mine.body.map((t) => t.slug)).toEqual(['acme_india', 'acme_usa']);

    const s1 = await call('POST', `/admin/switch/${a1.id}`, 'alice');
    expect(s1.body).toEqual({ tenant: 'acme_india' });
    expect(s1.setCookie).toMatch(/HttpOnly/i);
    // a forged header does not change the tenant
    const o1 = await call('GET', '/admin/orders', 'alice', { cookie: s1.cookie, headers: { 'x-tenant-id': b1.id, 'x-organization-id': orgB.id } });
    expect(o1.body.map((o) => o.item)).toEqual(['chai']);

    const s2 = await call('POST', '/admin/switch/acme_usa', 'alice', { cookie: s1.cookie });
    const o2 = await call('GET', '/admin/orders', 'alice', { cookie: s2.cookie });
    expect(o2.body.map((o) => o.item)).toEqual(['coffee']);
  });

  it('cannot reach another organization, another user cannot use the cookie', async () => {
    expect((await call('POST', `/admin/switch/${b1.id}`, 'alice')).status).toBe(403);
    expect((await call('POST', '/admin/switch/beta_shop', 'alice')).status).toBe(403);
    expect((await call('GET', '/admin/orders', 'alice')).status).toBe(401); // no switch yet
    const s = await call('POST', `/admin/switch/${a1.id}`, 'alice');
    expect((await call('GET', '/admin/orders', 'mallory', { cookie: s.cookie })).status).toBe(403);
  });

  it('detaching the tenant revokes the cookie; every switch and denial is audited', async () => {
    const s = await call('POST', `/admin/switch/${a2.id}`, 'alice');
    expect((await call('GET', '/admin/orders', 'alice', { cookie: s.cookie })).status).toBe(200);
    await tenant.manager.detachTenant(a2.id);
    expect((await call('GET', '/admin/orders', 'alice', { cookie: s.cookie })).status).toBe(403);

    const actions = (await tenant.storage.listAuditLogs(a2.id, 100)).map((l) => `${l.action}:${l.metadata?.outcome ?? ''}`);
    expect(actions).toContain('organization.tenant.switched:allowed');
    expect(actions).toContain('organization.access.denied:denied');
    const denied = (await tenant.storage.listAuditLogs(b1.id, 100)).filter((l) => l.action === 'organization.access.denied');
    expect(denied.length).toBeGreaterThanOrEqual(2);
    expect(denied[0]).toMatchObject({ actorId: 'alice', metadata: { organizationId: orgB.id, reason: 'not_org_admin' } });
  });
});
