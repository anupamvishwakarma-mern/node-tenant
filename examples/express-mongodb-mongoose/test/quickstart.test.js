/**
 * End-to-end test of the 5-Minute Quick Start: runs the REAL server.js
 * (db.js + models.js + tenant.js) against a real MongoDB.
 *
 * Skipped unless TENANT_TEST_MONGO_URI is set, e.g.
 *   TENANT_TEST_MONGO_URI=mongodb://127.0.0.1:27017 pnpm --filter example-express-mongodb-mongoose test
 * Uses a throwaway database that is dropped at the end.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const BASE = process.env.TENANT_TEST_MONGO_URI;
const DB = `nt_quickstart_e2e_${process.pid}`;
const PORT = 3900 + (process.pid % 90);
const cwd = fileURLToPath(new URL('..', import.meta.url));

/** HTTP request with a custom Host header (acme.localhost:PORT → tenant "acme"). */
function call(method, path, host, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        host: '127.0.0.1', port: PORT, path, method,
        headers: { host: `${host}:${PORT}`, ...(data ? { 'content-type': 'application/json' } : {}) },
      },
      (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve({ status: res.statusCode, body: out ? JSON.parse(out) : null }));
      },
    );
    req.on('error', reject);
    req.end(data);
  });
}

describe.skipIf(!BASE)('quick start (server.js) — Express + Mongoose + MongoDB', () => {
  let server;

  beforeAll(async () => {
    const uri = new URL(BASE);
    uri.pathname = `/${DB}`;
    server = spawn(process.execPath, ['server.js'], {
      cwd,
      env: { ...process.env, MONGO_URI: uri.toString(), PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise((resolve, reject) => {
      let log = '';
      const timer = setTimeout(() => reject(new Error(`server did not start:\n${log}`)), 20_000);
      const onData = (c) => {
        log += c;
        if (log.includes('Server ready')) { clearTimeout(timer); resolve(); }
      };
      server.stdout.on('data', onData);
      server.stderr.on('data', onData);
      server.on('exit', (code) => reject(new Error(`server exited (${code}):\n${log}`)));
    });
  }, 30_000);

  afterAll(async () => {
    server?.kill();
    const client = await new MongoClient(BASE).connect();
    await client.db(DB).dropDatabase();
    await client.close();
  });

  it('create tenant → create user → read user → scoping is automatic', async () => {
    expect(await call('POST', '/tenants', 'localhost', { name: 'Acme Corp', slug: 'acme' }))
      .toEqual({ status: 201, body: { name: 'Acme Corp', slug: 'acme' } });
    expect((await call('POST', '/tenants', 'localhost', { name: 'Globex Inc', slug: 'globex' })).status).toBe(201);

    expect(await call('POST', '/users', 'acme.localhost', { name: 'Rahul', email: 'rahul@acme.com' }))
      .toEqual({ status: 201, body: { name: 'Rahul', email: 'rahul@acme.com' } });
    await call('POST', '/users', 'globex.localhost', { name: 'Priya', email: 'priya@globex.com' });

    expect(await call('GET', '/users', 'acme.localhost'))
      .toEqual({ status: 200, body: [{ name: 'Rahul', email: 'rahul@acme.com' }] });
    expect(await call('GET', '/users', 'globex.localhost'))
      .toEqual({ status: 200, body: [{ name: 'Priya', email: 'priya@globex.com' }] });
  });

  it('every stored user carries its tenantId', async () => {
    const client = await new MongoClient(BASE).connect();
    const db = client.db(DB);
    const acme = await db.collection('tenants').findOne({ slug: 'acme' });
    const users = await db.collection('users').find({}).toArray();
    await client.close();
    expect(users.find((u) => u.name === 'Rahul').tenantId).toBe(acme.id);
    expect(users.find((u) => u.name === 'Priya').tenantId).not.toBe(acme.id);
  });

  it('401 without a tenant subdomain or for an unknown tenant', async () => {
    expect(await call('GET', '/users', 'localhost')).toEqual({ status: 401, body: { error: 'Tenant not found' } });
    expect((await call('GET', '/users', 'nobody.localhost')).status).toBe(401);
  });

  it('400 for an unsafe or duplicate slug', async () => {
    const bad = await call('POST', '/tenants', 'localhost', { name: 'Bad', slug: 'acme; DROP DATABASE' });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/Invalid tenant slug/);
    const dup = await call('POST', '/tenants', 'localhost', { name: 'Acme again', slug: 'acme' });
    expect(dup).toEqual({ status: 400, body: { error: '[tenant-core] Tenant slug "acme" already exists' } });
  });
});
