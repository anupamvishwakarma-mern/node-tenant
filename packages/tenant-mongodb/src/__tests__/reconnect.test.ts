/** Needs TENANT_TEST_MONGO_URI. MongoDB is down when the app starts, and comes back later. */
import { describe, it, expect, afterAll } from 'vitest';
import net from 'node:net';
import { MongoClient } from 'mongodb';
import { createTenant } from '@node-tenant/tenant-core';
import { createMongoAdapter } from '../index.js';

const URI = process.env['TENANT_TEST_MONGO_URI'];

describe.skipIf(!URI)('MongoDB is down at startup', () => {
  const db = `reconnect_${Date.now().toString(36)}`;
  const sockets = new Set<net.Socket>();
  let proxy: net.Server | undefined;
  afterAll(async () => {
    for (const s of sockets) s.destroy();
    proxy?.close();
    const client = await MongoClient.connect(URI!);
    await client.db(db).dropDatabase();
    await client.close();
  });

  it('the first call fails, and later calls work without a restart', async () => {
    const target = new URL(URI!);
    // a free port that nobody listens on yet
    const port = await new Promise<number>((resolve) => {
      const s = net.createServer().listen(0, '127.0.0.1', () => {
        const p = (s.address() as net.AddressInfo).port;
        s.close(() => resolve(p));
      });
    });
    const tenant = createTenant({
      adapter: createMongoAdapter({ connection: `mongodb://127.0.0.1:${port}/${db}?directConnection=true&serverSelectionTimeoutMS=1000` }),
    });
    await expect(tenant.ensureTenant({ name: 'A', slug: 'acme' })).rejects.toThrow();

    proxy = net.createServer((s) => {
      const up = net.connect(Number(target.port || 27017), target.hostname);
      for (const x of [s, up]) { sockets.add(x); x.on('error', () => undefined); }
      s.pipe(up).pipe(s);
    });
    await new Promise<void>((r) => proxy!.listen(port, '127.0.0.1', () => r()));
    expect((await tenant.ensureTenant({ name: 'A', slug: 'acme' })).slug).toBe('acme');
    await tenant.close();
  }, 20_000);
});
