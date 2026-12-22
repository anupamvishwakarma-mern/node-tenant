# Configuration


## tenantMiddleware options

**Simple explanation:** Two options are required. The other two change what happens without a tenant.

| Name | Type | Default | Description |
|---|---|---|---|
| `manager` | `TenantManager` | — | Required. Use `tenant.manager`. |
| `resolver` | `(req) => { tenantId } \| null` | — | Required. Use `tenant.resolver` or your own. |
| `required` | `boolean` | `true` | `false` = requests without a tenant continue (no 401). |
| `onNotFound` | `(req, res, next) => void` | 401 JSON | Your own response when no tenant is found. |

```js
import { tenantMiddleware } from '@node-tenant/tenant-express';
import { tenant } from './tenant.js';

app.use(
  tenantMiddleware({
    manager: tenant.manager,
    resolver: tenant.resolver,
    required: true,
    onNotFound: (req, res) => res.redirect('https://example.com/find-your-company'),
  }),
);
```

**What happened here?** Visitors without a tenant go to another page.

### Common Mistakes

- Using `onNotFound` with `required: false`. It never runs.
- Writing `strategy` or `headerName` here. They belong to [`createTenant()`](../tenant-core/configuration.md#createtenant-options).

### Advanced notes

The options are not checked at startup. A missing `manager` fails on the first request.

## Environment variables

**Simple explanation:** This package reads no environment variables.

| Name | Type | Default | Description |
|---|---|---|---|
| `PORT` | `number` | — | Only a common habit in Express apps. Your code reads it. |

```js
const port = Number(process.env.PORT ?? 3000);
console.log(typeof port);
// Output: number
```

### Common Mistakes

- Expecting the package to read `DATABASE_URL`. Pass it to your adapter.

### Advanced notes

Environment variables are always strings. Convert numbers yourself.
