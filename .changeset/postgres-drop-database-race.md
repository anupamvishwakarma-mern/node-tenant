---
"@node-tenant/tenant-postgres": patch
---

Deleting a `database`-strategy tenant (`deleteTenant(id, { deleteData: true })`) could crash the process with an unhandled `terminating connection due to administrator command` error (code `57P01`). pg-pool's `end()` returns before its connections have closed, so `DROP DATABASE … WITH (FORCE)` could kill them mid-close and the pool re-emitted the error with nobody listening. The adapter now waits until every connection of a pool has closed before dropping its database (and in `close()`), and ignores errors from a pool that is shutting down.
