import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTenant, InvalidTenantSlugError } from '@node-tenant/tenant-core';
import { createMemoryAdapter } from '@node-tenant/tenant-core/testing';

// A fresh in-memory setup for every test: no database needed
const setup = async () => {
  const tenant = createTenant({ adapter: createMemoryAdapter(), resolver: 'header' });
  await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });
  await tenant.addTenant({ name: 'Globex Inc', slug: 'globex' });
  return tenant;
};

test('Acme data stays in Acme', async () => {
  const tenant = await setup();
  await tenant.runAsTenant('acme', () => tenant.db('notes').insert({ text: 'secret' }));
  const seen = await tenant.runAsTenant('globex', () => tenant.db('notes').find());
  assert.deepEqual(seen, []);
});

test('a bad slug is refused', async () => {
  const tenant = await setup();
  await assert.rejects(tenant.addTenant({ name: 'X', slug: 'Bad Corp' }), InvalidTenantSlugError);
});

test('no tenant → 401, suspended → 403', async () => {
  const tenant = await setup();
  const acme = await tenant.getTenant('acme');
  await tenant.manager.updateTenant(acme.id, { status: 'suspended' });
  const call = (headers) => new Promise((resolve) => {
    const res = { statusCode: 200, setHeader() {}, end: () => resolve(res.statusCode) };
    tenant.middleware()({ headers }, res, () => resolve(200));
  });
  assert.equal(await call({}), 401);
  assert.equal(await call({ 'x-tenant-id': 'acme' }), 403);
  assert.equal(await call({ 'x-tenant-id': 'globex' }), 200);
});

test('deleteData removes the tenant and its data', async () => {
  const tenant = await setup();
  await tenant.runAsTenant('globex', () => tenant.db('notes').insert({ text: 'bye' }));
  const result = await tenant.deleteTenant('globex', { deleteData: true });
  assert.equal(result.deletedDocuments, 1);
  assert.equal(await tenant.getTenant('globex'), null);
});

test('outside a request there is no tenant', async () => {
  const tenant = await setup();
  assert.equal(tenant.current(), undefined);
  assert.throws(() => tenant.currentOrThrow());
});
