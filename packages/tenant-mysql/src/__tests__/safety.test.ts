import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import mysql from 'mysql2/promise';
import { createTenant } from '@node-tenant/tenant-core';
import { createMysqlAdapter, createMysqlDialect } from '../index.js';

const URL_ = process.env['TENANT_TEST_MYSQL_URL'];
const RUN = `safety_${process.pid}`;
const PREFIX = `${RUN}_t_`;
const urlFor = (db: string) => {
  const u = new URL(URL_!);
  u.pathname = `/${db}`;
  return u.toString();
};
const admin = async (sql: string) => {
  const c = await mysql.createConnection({ uri: URL_!, multipleStatements: true });
  try {
    return (await c.query(sql))[0] as unknown as Array<Record<string, unknown>>;
  } finally {
    await c.end();
  }
};

describe.skipIf(!URL_)('real MySQL', { timeout: 60_000 }, () => {
  beforeAll(async () => {
    await admin(`CREATE DATABASE ${RUN}_a; CREATE DATABASE ${RUN}_b`);
  });
  afterAll(async () => {
    for (const db of [`${RUN}_a`, `${RUN}_b`, `${PREFIX}acme`, `${PREFIX}reports`]) await admin(`DROP DATABASE IF EXISTS ${db}`);
  });
  const make = (db: string) => {
    const adapter = createMysqlAdapter({ connection: urlFor(db), dbPrefix: PREFIX });
    return { adapter, tenant: createTenant({ strategy: 'database', resolver: 'header', adapter }) };
  };

  it('never turns an object value into SQL', async () => {
    const d = createMysqlDialect(urlFor(`${RUN}_a`));
    const r = await d.query({ kind: 'main' }, 'SELECT ? AS v', [{ id: 1 }]);
    expect(r.rows[0]?.['v']).toBe('[object Object]');
    await d.close();
  });

  it('never adopts or drops a database it did not make', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await admin(`CREATE DATABASE ${PREFIX}reports; CREATE TABLE ${PREFIX}reports.keep (x int)`);
    const one = make(`${RUN}_a`);
    await expect(one.tenant.addTenant({ name: 'R', slug: 'reports' })).rejects.toThrow(/already exists/);
    expect(await one.tenant.storage.getTenantBySlug('reports')).toBeNull();

    const acme = await one.tenant.addTenant({ name: 'Acme', slug: 'acme' });
    const two = make(`${RUN}_b`); // a second app on the same server
    await expect(two.tenant.addTenant({ name: 'Acme', slug: 'acme' })).rejects.toThrow(/another tenant/);
    await two.adapter.deprovision({ ...acme, id: 'someone-else' });
    expect(await admin(`SELECT tenant_id FROM ${PREFIX}acme._tenant_owner`)).toEqual([{ tenant_id: acme.id }]);

    await one.tenant.deleteTenant(acme.id, { deleteData: true });
    expect(await admin(`SHOW DATABASES LIKE '${PREFIX}acme'`)).toHaveLength(0);
    expect(await admin(`SHOW TABLES FROM ${PREFIX}reports`)).toHaveLength(1);
    await one.adapter.close?.();
    await two.adapter.close?.();
  });
});
