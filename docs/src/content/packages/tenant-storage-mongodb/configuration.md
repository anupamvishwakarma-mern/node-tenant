# Configuration


## Storage options

**Simple explanation:** There is one option. Most apps never set it.

| Name | Type | Default | Description |
|---|---|---|---|
| `autoIndex` | `boolean` | `true` | Create the indexes on first use. |

```js
import { mongooseStorage } from '@node-tenant/tenant-storage-mongodb';

const storage = mongooseStorage(undefined, { autoIndex: false });
```

**What happened here?** The first argument is the connection. `undefined` means "use the default Mongoose connection".

### Common Mistakes

- Writing `mongooseStorage({ autoIndex: false })`. The options are the **second** argument.

### Advanced notes

Collection names are fixed. To separate two apps, use two databases.

## Environment variables

**Simple explanation:** This package reads none. Your app reads them and connects.

| Name | Type | Default | Description |
|---|---|---|---|
| `MONGO_URI` | `string` | — | Example name from the quick start, for `mongoose.connect()` |

```bash
MONGO_URI="mongodb://127.0.0.1:27017/my_tenant_app" node server.js
```

### Common Mistakes

- Leaving the database name out of the URI. MongoDB then uses a database called `test`.

### Advanced notes

Your database user needs the right to create indexes, or use `autoIndex: false`.
