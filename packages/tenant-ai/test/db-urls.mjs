// Connection URLs for the tenant-ai real-database tests, derived from the repo-wide test env vars
// (scripts/test-adapters.mjs / docker-compose.test.yml). Each test run uses its own database: tenant_ai_test.
// Returns only the databases whose env var is set.
export function aiTestUrls(env = process.env) {
  const out = {};
  const swapDb = (url, db) => {
    const u = new URL(url);
    u.pathname = `/${db}`;
    return u.toString();
  };
  if (env.TENANT_TEST_PG_URL) out.pg = swapDb(env.TENANT_TEST_PG_URL, 'tenant_ai_test');
  if (env.TENANT_TEST_MYSQL_URL) out.mysql = swapDb(env.TENANT_TEST_MYSQL_URL, 'tenant_ai_test');
  if (env.TENANT_TEST_MSSQL_URL) {
    const u = new URL(env.TENANT_TEST_MSSQL_URL);
    out.mssql =
      `sqlserver://${u.hostname}:${u.port || 1433};database=tenant_ai_test;user=${decodeURIComponent(u.username)};` +
      `password=${decodeURIComponent(u.password)};encrypt=false;trustServerCertificate=true`;
  }
  return out;
}
