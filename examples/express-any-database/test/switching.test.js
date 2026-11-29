/**
 * The switching story, proven: the SAME app.js runs on MongoDB and on PostgreSQL.
 * Only the setup file differs (tenant.js vs tenant.postgres.js) — and only in 2 lines.
 *
 * Needs both databases:
 *   TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017
 *   TENANT_TEST_PG_URL=postgres://tenant:tenant_test_pw@127.0.0.1:55432/tenant_test
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app.js';

const MONGO = process.env.TENANT_TEST_MONGO_URI;
const PG = process.env.TENANT_TEST_PG_URL;
const dir = fileURLToPath(new URL('..', import.meta.url));
const run = Math.random().toString(36).slice(2, 8);

function call(port, method, path, host, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request(
      { host: '127.0.0.1', port, path, method, headers: { host: `${host}:${port}`, ...(data ? { 'content-type': 'application/json' } : {}) } },
      (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(out) }));
      },
    );
    req.on('error', reject);
    req.end(data);
  });
}

/** The same requests, in the same order, whatever the database. */
async function scenario(tenant) {
  const server = createApp(tenant).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const port = server.address().port;
  const acme = `acme_${run}`;
  const globex = `globex_${run}`;
  try {
    return [
      await call(port, 'POST', '/tenants', 'localhost', { name: 'Acme Corp', slug: acme }),
      await call(port, 'POST', '/tenants', 'localhost', { name: 'Globex Inc', slug: globex }),
      await call(port, 'POST', '/users', `${acme}.localhost`, { name: 'Rahul', email: 'rahul@acme.com' }),
      await call(port, 'POST', '/users', `${acme}.localhost`, { name: 'Amit', email: 'amit@acme.com' }),
      await call(port, 'POST', '/users', `${globex}.localhost`, { name: 'Priya', email: 'priya@globex.com' }),
      await call(port, 'GET', '/users', `${acme}.localhost`),
      await call(port, 'GET', '/users', `${globex}.localhost`),
      await call(port, 'GET', '/users', 'localhost'),
      await call(port, 'POST', '/tenants', 'localhost', { name: 'Bad', slug: 'bad-slug' }),
    ];
  } finally {
    server.close();
    for (const slug of [acme, globex]) await tenant.deleteTenant(slug, { deleteData: true }).catch(() => undefined);
    await tenant.close();
  }
}

describe('switching databases = setup file only', () => {
  it('the two setup files differ ONLY in the import line and the adapter line', () => {
    const a = fs.readFileSync(`${dir}tenant.js`, 'utf8').split(/\r?\n/);
    const b = fs.readFileSync(`${dir}tenant.postgres.js`, 'utf8').split(/\r?\n/);
    expect(a.length).toBe(b.length);
    const changed = a.map((line, i) => [line, b[i]]).filter(([x, y]) => x !== y);
    expect(changed.map(([x]) => x.trim().split(' ')[0])).toEqual(['import', 'adapter:']);
  });

  it.skipIf(!MONGO || !PG)('the SAME app.js gives the SAME responses on MongoDB and PostgreSQL', async () => {
    process.env.DATABASE_URL = `${MONGO}/switch_${run}`;
    const mongoSetup = await import('../tenant.js');
    const onMongo = await scenario(mongoSetup.tenant);

    process.env.DATABASE_URL = PG;
    const pgSetup = await import('../tenant.postgres.js');
    const onPostgres = await scenario(pgSetup.tenant);

    expect(onMongo).toEqual(onPostgres);
    // and the responses are the right ones
    expect(onMongo[5]).toEqual({ status: 200, body: [{ name: 'Amit', email: 'amit@acme.com' }, { name: 'Rahul', email: 'rahul@acme.com' }] });
    expect(onMongo[6]).toEqual({ status: 200, body: [{ name: 'Priya', email: 'priya@globex.com' }] });
    expect(onMongo[7]).toEqual({ status: 401, body: { error: 'Tenant not found' } });
    expect(onMongo[8].status).toBe(400);

    const { MongoClient } = await import('mongodb');
    const c = await new MongoClient(MONGO).connect();
    await c.db(`switch_${run}`).dropDatabase();
    await c.close();
  }, 120_000);
});
