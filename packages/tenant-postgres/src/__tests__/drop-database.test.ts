/**
 * Regression: dropping a tenant database while its pool still has idle clients.
 *
 * pg-pool's `end()` resolves once idle clients are *removed from its list*, before their sockets
 * have closed, and leaves its idle `error` listener on them. A `DROP DATABASE … WITH (FORCE)` right
 * after could terminate those still-closing backends (FATAL 57P01), which the pool re-emitted as an
 * unhandled `error` event and crashed the process. Skipped unless TENANT_TEST_PG_URL is set.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { createPostgresDialect } from '../adapter.js';

const URL_ = process.env['TENANT_TEST_PG_URL'];
const run = `dropdb_${process.pid}_${Math.random().toString(36).slice(2, 6)}`;

describe.skipIf(!URL_)('postgres dropDatabase with an open tenant pool', () => {
  const unhandled: unknown[] = [];
  const onUncaught = (err: unknown) => unhandled.push(err);
  const dialect = URL_ ? createPostgresDialect(URL_) : undefined;

  beforeAll(() => {
    process.on('uncaughtException', onUncaught);
  });
  afterAll(async () => {
    process.off('uncaughtException', onUncaught);
    await dialect?.close();
  });

  it('closes every pooled connection before dropping, so no 57P01 escapes', async () => {
    const d = dialect!;
    for (let i = 0; i < 15; i++) {
      const name = `${run}_${i}`;
      await d.createDatabase(name);
      const target = { kind: 'database' as const, name };
      // open several connections at once, so the pool holds several idle clients
      await Promise.all(Array.from({ length: 8 }, () => d.query(target, 'SELECT pg_sleep(0.01)')));
      await d.dropDatabase(name);
      // give a late FATAL from a terminated backend time to arrive
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(unhandled).toEqual([]);
    const admin = new pg.Client({ connectionString: URL_! });
    await admin.connect();
    try {
      const left = await admin.query('SELECT datname FROM pg_database WHERE datname LIKE $1', [`${run}%`]);
      expect(left.rows).toEqual([]);
    } finally {
      await admin.end();
    }
  }, 60_000);
});
