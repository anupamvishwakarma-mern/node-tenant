---
"@node-tenant/tenant-prisma": patch
---

`deleteTenant(id, { deleteData: true })` now works on Prisma 7. Prisma 7 does not say which side of a relation holds the foreign key, so a parent table could be deleted before its child and fail. The cleaner now retries a table that fails with a foreign-key error (P2003) after the others. Tested on Prisma 5.22, 6.19 and 7.10; `@prisma/client` peer range is now `>=5.0.0 <8`.
