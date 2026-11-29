import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "tenant-postgres — node-tenant" };

// Old URL kept so existing links still work. PostgreSQL is now a supported adapter.
export default function Page() {
  return (
    <>
      <h1>@node-tenant/tenant-postgres</h1>
      <p>
        PostgreSQL is supported. It has all three strategies: <code>tenantId</code>, <code>schema</code> and{" "}
        <code>database</code>, plus migrations.
      </p>
      <p>
        See <Link href="/docs/database-support">Database Support</Link> for setup, and{" "}
        <Link href="/docs/switching-databases">Switching Databases</Link> to move an app from MongoDB.
      </p>
    </>
  );
}
