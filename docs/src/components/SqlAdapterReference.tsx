import Link from "next/link";

/** Sections shared by the tenant-postgres / tenant-mysql / tenant-sqlserver pages. */
export function SqlAdapterReference({ factory, urlExample }: { factory: string; urlExample: string }) {
  return (
    <>
      <h2 id="options">Options</h2>
      <p>
        <code>{factory}(options)</code> takes:
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Option</th><th>Default</th><th>What it does</th></tr>
          </thead>
          <tbody>
            <tr><td><code>connection</code></td><td>—</td><td>Connection string, e.g. <code>{urlExample}</code>. Required.</td></tr>
            <tr><td><code>dbPrefix</code></td><td><code>&apos;tenant_&apos;</code></td><td>Name prefix for per-tenant schemas / databases: <code>tenant_acme</code>.</td></tr>
            <tr><td><code>migrationsFolder</code></td><td>—</td><td>Folder with <code>.sql</code> files for <code>tenant.migrate()</code>.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="tables">Tables it creates</h2>
      <p>You don&apos;t write these. The adapter creates them the first time it runs.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Table</th><th>Where</th><th>What it holds</th></tr>
          </thead>
          <tbody>
            <tr><td><code>tenants</code>, <code>tenant_domains</code>, <code>tenant_organizations</code></td><td>Main database</td><td>The list of tenants, their domains and organizations.</td></tr>
            <tr><td><code>tenant_relationships</code>, <code>resource_shares</code>, <code>audit_logs</code></td><td>Main database</td><td>Links between tenants, shared resources and the audit log.</td></tr>
            <tr><td>One table per <code>tenant.db(&apos;name&apos;)</code></td><td>Next to the tenant&apos;s data</td><td>Columns <code>id</code>, <code>tenant_id</code> and <code>data</code> (JSON). Made on first use.</td></tr>
            <tr><td><code>_tenant_migrations</code></td><td>Next to the tenant&apos;s data</td><td>Which migration files already ran.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="adapter-api">Adapter methods</h2>
      <p>
        You normally call these through <code>tenant</code> (see <Link href="/docs/tenant-core">tenant-core</Link>). They
        are here for scripts and raw SQL.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Method</th><th>What it does</th></tr>
          </thead>
          <tbody>
            <tr><td><code>capabilities</code></td><td>Which strategies work, and whether migrations run. Reads nothing from the database.</td></tr>
            <tr><td><code>switchTo(tenant)</code></td><td>A connection pool for that tenant, for your own SQL.</td></tr>
            <tr><td><code>provision(tenant)</code> / <code>deprovision(tenant)</code></td><td>Create / drop the tenant&apos;s schema or database. Run for you when a tenant is added or deleted.</td></tr>
            <tr><td><code>migrate(tenant, folder?)</code> / <code>migrateAll(folder?)</code></td><td>Run new <code>.sql</code> files. <code>migrateAll</code> runs the shared database only once.</td></tr>
            <tr><td><code>close()</code></td><td>Close every pool. Call it at the end of scripts and tests.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="security">Safety</h2>
      <p>
        Tenant slugs are checked (<code>^[a-z0-9_]+$</code>) before they reach any SQL. Your values always go in as
        parameters, never pasted into the SQL text.
      </p>
    </>
  );
}
