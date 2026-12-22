/**
 * Upload middleware (multer, busboy) calls next() from an event of the request stream.
 * The tenant must still be known there. Real HTTP server: the events come from the socket.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTenant, TenantContextManager } from '../index.js';
import { createMemoryAdapter } from '../testing.js';

describe('tenant context in request events', () => {
  const tenant = createTenant({ adapter: createMemoryAdapter() });
  const agent = new http.Agent({ keepAlive: true, maxSockets: 4 });
  let server: http.Server;

  beforeAll(async () => {
    for (const slug of ['acme', 'globex']) await tenant.addTenant({ name: slug, slug });
    const mw = tenant.middleware();
    const inner = tenant.middleware({ required: false });
    server = http.createServer((req, res) => {
      const readBody = (done: () => void) => {
        req.on('data', () => seen.add(tenant.current()?.slug));
        req.on('end', done);
      };
      const seen = new Set<string | undefined>();
      const answer = () => res.end(JSON.stringify({ end: tenant.current()?.slug ?? null, data: [...seen].map((s) => s ?? null) }));
      if (req.url === '/no-tenant') return readBody(answer);
      void mw(req, res, () => {
        if (req.url === '/upload') return readBody(answer);
        if (req.url === '/run-as') {
          // reading the body inside runAsTenant() keeps THAT tenant for code that awaits
          void tenant.runAsTenant('globex', async () => {
            for await (const _ of req) seen.add(tenant.current()?.slug);
            answer();
          });
          return;
        }
        if (req.url === '/listener') {
          // a listener keeps the tenant that was active when it was added, also with once() and removeListener()
          const never = () => seen.add('removed listener');
          req.on('data', never);
          req.removeListener('data', never);
          void tenant.runAsTenant('globex', async () => {
            req.once('data', () => seen.add(`once ${tenant.current()?.slug}`));
            req.on('end', () => seen.add(`end ${tenant.current()?.slug}`));
          });
          setTimeout(() => readBody(answer), 5);
          return;
        }
        // a second middleware picks another tenant: the last one counts
        req.headers['x-tenant-id'] = 'globex';
        void inner(req, res, () => readBody(answer));
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  });
  afterAll(async () => {
    agent.destroy();
    await new Promise((r) => server.close(r));
  });

  const send = (path: string, slug: string, size = 300_000) =>
    new Promise<{ end: string | null; data: Array<string | null> }>((resolve, reject) => {
      const req = http.request(
        { agent, host: '127.0.0.1', port: (server.address() as AddressInfo).port, path, method: 'POST', headers: { 'x-tenant-id': slug, 'content-length': size } },
        (res) => {
          let text = '';
          res.on('data', (c) => (text += c)).on('end', () => resolve(JSON.parse(text)));
        },
      );
      req.on('error', reject);
      // second half later, so it really arrives as a new socket event
      req.write(Buffer.alloc(size / 2));
      setTimeout(() => req.end(Buffer.alloc(size / 2)), 20);
    });

  it('keeps the tenant while the body is read with callbacks', async () => {
    expect(await send('/upload', 'acme')).toEqual({ end: 'acme', data: ['acme'] });
  });

  it('never mixes tenants on shared keep-alive connections', async () => {
    const slugs = Array.from({ length: 24 }, (_, i) => (i % 2 ? 'acme' : 'globex'));
    const got = await Promise.all(slugs.map((s) => send('/upload', s)));
    expect(got).toEqual(slugs.map((s) => ({ end: s, data: [s] })));
    // the same connections, without the middleware: no tenant is left behind
    const none = await Promise.all(slugs.slice(0, 4).map((s) => send('/no-tenant', s)));
    for (const r of none) expect(r).toEqual({ end: null, data: [null] });
  });

  it('the last tenant middleware counts, and runAsTenant() is respected', async () => {
    expect(await send('/twice', 'acme')).toEqual({ end: 'globex', data: ['globex'] });
    expect(await send('/run-as', 'acme')).toEqual({ end: 'globex', data: ['globex'] });
    expect(await send('/listener', 'acme')).toEqual({ end: 'acme', data: ['once globex', 'acme', 'end globex'] });
  });

  it('works with a request object that has no events', async () => {
    let slug: string | undefined;
    await tenant.middleware()({ headers: { 'x-tenant-id': 'acme' } } as any, {} as any, () => { slug = TenantContextManager.current()?.slug; });
    expect(slug).toBe('acme');
  });
});
