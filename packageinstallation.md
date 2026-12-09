# Releasing packages (maintainer only)

Only these packages are published by `pnpm release` / `publish-all.ps1`: the 5 **REQUIRED** packages (`tenant-core`, `tenant-express`, `tenant-mongoose`, `tenant-mongodb`, `tenant-storage-mongodb`) and the 2 **PRISMA** packages (`tenant-storage-prisma`, `tenant-prisma`).
OPTIONAL / DELAYED packages are scaffolds — do not publish them (see `process.md` §2).

> ⚠️ Always publish with **pnpm** (`pnpm publish`, `pnpm release` or `publish-all.ps1`).
> The packages depend on `@node-tenant/tenant-core` as `"workspace:^"`. `pnpm publish` rewrites that to a real
> version range; plain `npm publish` does **not** and would ship a broken package.
>
> ⚠️ Never run `changeset publish` or `pnpm -r publish`: they publish **every** package whose version is not on npm
> yet — a dry run listed 14 unfinished scaffolds (tenant-ai, tenant-prisma, all DELAYED packages).

## 1. Version

```powershell
pnpm changeset            # describe your change (if not done yet)
pnpm changeset version    # bumps versions + writes CHANGELOG.md files
pnpm install              # refresh the lockfile
```

## 2. Build, test, publish

```powershell
npm login                 # once
pnpm build
pnpm test
.\publish-all.ps1         # publishes the 5 required + 2 Prisma packages in the right order (core first)
# or: pnpm release        # builds + tests + publishes the same 7 packages (filtered)
```

## 3. Check what users get

```powershell
npm view @node-tenant/tenant-core version
npm view @node-tenant/tenant-mongoose version
```

Then follow "Verify the quick start like a new user would" in `process.md`, but install from npm instead of tarballs.

## Scaffold packages that are already on npm

`@node-tenant/tenant-storage-prisma@0.1.2` and `@node-tenant/tenant-postgres@0.1.0` were published earlier but are not ready.
To stop people installing them by mistake, run these yourself (they change the public registry).

**1. Add the `experimental` dist-tag** (what the brief asks for):

```powershell
npm dist-tag add @node-tenant/tenant-storage-prisma@0.1.2 experimental
npm dist-tag add @node-tenant/tenant-postgres@0.1.0 experimental
npm dist-tag ls @node-tenant/tenant-postgres     # latest: 0.1.0, experimental: 0.1.0
```

Note: npm requires a `latest` tag, so `latest` still points at the same (only) version. The tag alone does not stop `npm install`.

**2. Deprecate them** — this is what users actually see (a warning on install):

```powershell
npm deprecate "@node-tenant/tenant-storage-prisma@<=0.1.2" "Experimental scaffold - not ready yet. See https://github.com/anupamvishwakarma-mern/node-tenant#roadmap--coming-soon"
npm deprecate "@node-tenant/tenant-postgres@<=0.1.0" "Experimental scaffold - not ready yet. See https://github.com/anupamvishwakarma-mern/node-tenant#roadmap--coming-soon"
```

`npm deprecate` shows a warning on install and can be undone (`npm deprecate <pkg>@<range> ""`).
For future pre-releases, publish with a tag so `latest` is untouched: `pnpm publish --tag experimental`.

# npm login
# cd /packages/tenant-core
# npm publish --access public