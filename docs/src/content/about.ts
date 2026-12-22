/**
 * Why / when / where / how, and the theory, for each docs page. Rendered by components/About.tsx.
 * Supported in the text: `code`, **bold**, [links](/docs/...). Follow the style guide in process.md.
 */
export type AboutPage = {
  why: string[];
  use?: string[];
  skip?: string[];
  where?: string[];
  how?: string[];
  /** Heading above `how`. Default: "How does it work?" */
  howTitle?: string;
  theory: Array<{ title: string; text: string[] }>;
};

const poolTheory = (driver: string, extra: string) => ({
  title: "What is a connection pool?",
  text: [
    `Opening a database connection takes time. So ${driver} keeps a few connections open and reuses them. That group is called a **pool**. This adapter allows up to 10 connections per pool.`,
    extra,
  ],
});

const migrationTheory = {
  title: "What is a migration?",
  text: [
    "A migration is a small `.sql` file that changes your tables. For example, it adds an `invoices` table. You keep these files in Git, next to your code.",
    "With one customer you run each file once. With 100 schemas or databases, each file must run 100 times. Doing that by hand goes wrong sooner or later. So the adapter writes down which files ran for which tenant, in a table called `_tenant_migrations`. A second run skips them.",
  ],
};

const jsonTheory = {
  title: "How tenant.db() stores data",
  text: [
    "`tenant.db('notes')` creates a table called `notes` for you. Each record is saved as JSON in one column. JSON is text that holds fields and values. So you can start without designing tables.",
    "This has a price. The database has no index on the fields inside, so searching a big table is slow. An index works like the index of a book: it finds a row without reading every page. For big tables, make your own tables with migrations.",
  ],
};

const pages = {
  "what-is-this": {
    why: [
      "Imagine you build a billing app. Your first customer is Acme. Then Globex wants it too. You could copy the app and the database for Globex. That works for two customers. With 200 customers, every bug fix means 200 updates.",
      "So most online products run **one app for all customers**. This is cheaper and quicker to update. But it brings one big danger: a single forgotten filter shows Acme's invoices to Globex.",
      "This library removes that danger from your daily work. It adds the filter for you. If no tenant is known, the query fails instead of showing everyone's data.",
    ],
    use: [
      "**At the start of a new app**, when you know that more than one company will use it.",
      "**When your app has one customer and the second one arrives.** Your old records then need a `tenantId` first.",
      "**When you filter by customer by hand today** and worry about missing one place.",
    ],
    skip: [
      "Your app serves one company only.",
      "Your users are single people who never share data in a team. A normal `userId` filter is enough.",
    ],
    where: [
      "It sits in the middle: after the request arrives, and before your database is asked. Your routes stay normal Express routes. Login stays your job. The library knows **which customer** a request is for. It does not know **who** the user is.",
    ],
    how: [
      "A request arrives at `acme.myapp.com/users`.",
      "The resolver reads `acme` from the address and finds that tenant in your list.",
      "The library remembers Acme for this one request.",
      "Your route calls `User.find()`. The library adds `tenantId` to the filter.",
      "The answer holds only Acme's users.",
    ],
    theory: [
      {
        title: "Single-tenant and multi-tenant",
        text: [
          "**Single-tenant** means every customer gets their own copy of the app. Think of separate houses. It is private, but you repair every roof on its own.",
          "**Multi-tenant** means all customers share one app. Think of a block of flats. The building is shared, but every flat has its own key. This library is the lock on each door.",
        ],
      },
      {
        title: "Why not filter by hand?",
        text: [
          "You can write `User.find({ tenantId })` yourself. The problem is that you must remember it every time. An app with 300 queries has 300 chances to forget. A forgotten filter gives no error. The page looks fine, and it shows another customer's data.",
          "The better idea is **safe by default**. The filter is added in one place, for every query. Doing the right thing needs no extra work.",
        ],
      },
      {
        title: "Data isolation is not login",
        text: [
          "**Authentication** asks: who are you? **Authorization** asks: what may you do? **Isolation** asks: whose data is this? You need all three.",
          "This library does isolation. Your app must still check that the logged-in user belongs to the tenant in the address.",
        ],
      },
    ],
  },

  strategy: {
    why: [
      "All customers use the same app, but their data must stay apart. There is more than one way to do that. Each way is a trade between **cost** and **separation**. More separation means more work and more cost.",
      "Think of a building. Tenants can share one big room with name tags (`tenantId`). They can have their own room (`schema`). Or they can have their own house (`database`).",
    ],
    howTitle: "How do you choose?",
    how: [
      "**Do you use MySQL or MongoDB?** Then `schema` is not possible. Choose between `tenantId` and `database`.",
      "**Does a contract or a law ask for a separate database?** Choose `database`.",
      "**Do you want separate tables in one PostgreSQL or SQL Server database?** Choose `schema`.",
      "**None of these?** Choose `tenantId`.",
    ],
    theory: [
      {
        title: "tenantId: shared tables",
        text: [
          "All customers share the same tables. Every record has a `tenantId`, like a name tag. A new customer is one new row, so sign-up is quick. One migration updates everyone.",
          "The weak side: separation depends on the filter. The library adds it to its own queries. Your raw queries must add it themselves. Restoring a backup for one customer is also harder, because the backup holds everyone.",
        ],
      },
      {
        title: "schema: separate tables",
        text: [
          "A schema is a named group of tables inside one database. Acme has `tenant_acme.users` and Globex has `tenant_globex.users`. A query on Acme's table can't return Globex's rows.",
          "The weak side: 500 customers means 500 copies of every table. Each migration then runs 500 times.",
        ],
      },
      {
        title: "database: separate databases",
        text: [
          "Each customer gets a full database. You can back it up, restore it or delete it alone.",
          "The weak side is cost. Many databases need many connections, and a server has a limit. This fits a few big customers, not thousands of small ones.",
        ],
      },
      {
        title: "What does \"change later\" mean?",
        text: [
          "You can change the strategy in `tenant.js` at any time. New tenants then use the new one. Tenants that exist keep their old strategy, and their data stays where it is. Moving old data is a separate job that you do yourself.",
          "You can also mix. Most tenants use `tenantId`, and one big customer gets `addTenant({ strategy: 'database' })`.",
        ],
      },
    ],
  },

  "database-support": {
    why: [
      "Every database speaks its own language. PostgreSQL has schemas, MySQL does not. MongoDB has no SQL. Without an adapter, your app must know all these differences.",
      "An **adapter** hides them. Think of a travel plug: your charger stays the same, and only the plug changes per country.",
    ],
    use: [
      "Use an adapter when you want one setup line, `tenant.db()` and migrations.",
      "Use [tenant-mongoose](/docs/tenant-mongoose) or [tenant-prisma](/docs/tenant-prisma) when your app already has models there.",
    ],
    where: ["The adapter goes in one file, `tenant.js`. Your routes never import it."],
    theory: [
      {
        title: "One contract, four databases",
        text: [
          "All adapters follow the same **contract**: a fixed list of functions that each one must have. The same test suite runs against every adapter. So `find()` behaves the same on MongoDB and on MySQL.",
        ],
      },
      {
        title: "Why fail at startup?",
        text: [
          "A wrong setting can fail at two moments: when the app starts, or when a customer clicks a button. The first one is better. You see it, and your customer does not. So the adapter tells the core what it supports, and the core checks it before the first request.",
        ],
      },
      jsonTheory,
    ],
  },

  "switching-databases": {
    why: [
      "Needs change. You may start on MongoDB, and later a customer asks for PostgreSQL. If database code is in every route, moving means a rewrite. With `tenant.db()`, the database is named in one file only.",
    ],
    use: [
      "Your company moves to another database.",
      "You want a small database for local work and another one in production.",
    ],
    skip: ["You use many raw queries, Mongoose models or Prisma models. Those must be rewritten by hand."],
    theory: [
      {
        title: "Code moves, data does not",
        text: [
          "Changing `tenant.js` changes where the app reads and writes **from now on**. The new database starts empty. Your old records stay in the old database.",
          "To move them, write a script that reads from the old one and writes to the new one. Do it for each tenant, inside `runAsTenant()`. Test it on a copy first.",
        ],
      },
      {
        title: "What you give up",
        text: [
          "Code that works on four databases can only use what all four can do. So `tenant.db()` has simple filters and no joins. Do you need the special powers of one database? Use its own queries and accept that this part can't move.",
        ],
      },
    ],
  },

  "mongodb-packages": {
    why: [
      "There are two common ways to use MongoDB in Node.js. Some apps use **Mongoose**, with models and validation. Others use the **native driver**, with plain collections. Each way needs its own kind of filter, so there are two packages.",
    ],
    theory: [
      {
        title: "Three jobs, three packages",
        text: [
          "A multi-tenant app on MongoDB has three jobs. First, remember who the tenants are: `tenant-storage-mongodb`. Second, filter your models: `tenant-mongoose`. Third, create and open tenant databases: `tenant-mongodb`.",
          "They are separate so that you install only what you use. An app without Mongoose does not have to install Mongoose.",
        ],
      },
      {
        title: "How do they know the same tenant?",
        text: [
          "All packages read the current tenant from `tenant-core`. So a Mongoose query and a `tenant.db()` call in one route always work for the same tenant. This needs one shared copy of `tenant-core`. Update all `@node-tenant` packages together.",
        ],
      },
    ],
  },

  organizations: {
    why: [
      "A tenant keeps data apart. That is good, until one company owns two tenants. Acme's manager then needs two logins, and you can't see that both websites belong to one customer.",
      "The wrong fix is to put both websites in one tenant. Their data then mixes. An organization solves it: the data stays apart, and the owner is known.",
    ],
    theory: [
      {
        title: "Two levels: company and website",
        text: [
          "Think of a hotel group. Each hotel has its own guests, rooms and keys. The group owns them all. The **tenant** is the hotel. The **organization** is the group.",
          "The organization holds no app data. It is only a link between tenants. So adding or removing it never changes a customer's records.",
        ],
      },
      {
        title: "Why does an admin work in one tenant at a time?",
        text: [
          "A screen that mixes tenants needs queries without a tenant filter. That is the exact mistake this library prevents. So an admin **switches** instead, like a manager who walks from one hotel to the next.",
        ],
      },
      {
        title: "Why a signed token?",
        text: [
          "The browser must remember which tenant the admin chose. But a user can change anything in the browser. So the server signs the choice with a secret key. A signature is like a wax seal: change one letter, and the seal breaks.",
          "A valid seal alone is not enough. The person may have lost the job yesterday. So the library also asks your `getRole()` again on every request.",
        ],
      },
    ],
  },

  "tenant-core": {
    why: [
      "In a multi-tenant app, every part asks the same question: **which customer is this for?** The route needs it. The database query needs it. The email code needs it.",
      "Without help, you pass `tenantId` through every function. One missed place is a data leak. tenant-core answers the question once per request, and every part of your code can read the answer.",
    ],
    use: [
      "Always. Every other node-tenant package needs it.",
      "Also without Express: in scripts, cron jobs and queue workers, with `tenant.runAsTenant()`.",
    ],
    skip: ["Your app has one customer and will never have a second one."],
    where: [
      "You create it once, in a file called `tenant.js`. Then you add `app.use(tenant.middleware())` **before** your routes. Every route after that line has a tenant.",
      "Put public pages, such as your home page or a health check, before that line. They have no tenant, and the middleware would answer 401.",
    ],
    how: [
      "The middleware gives the request to the **resolver**. It reads the subdomain, domain, path or header.",
      "The core looks up that tenant in your **storage**. Unknown tenant: 401. Paused tenant: 403.",
      "The core saves the tenant in the **context** of this request.",
      "Your route runs. Database packages read the context and filter by it.",
      "The request ends, and the context is gone.",
    ],
    theory: [
      {
        title: "How can every function know the tenant?",
        text: [
          "A Node.js server handles many requests at the same time. A global variable can't hold the tenant, because Acme's request would overwrite Globex's.",
          "Node.js has a tool for this: `AsyncLocalStorage`. Think of a name badge. Each request gets its own badge at the door. It keeps the badge through every `await`, promise and timer. `tenant.current()` reads the badge.",
          "The badge does not leave the building. A queue worker is another process, so it has no badge. Send the tenant id with the job, and call `runAsTenant()` in the worker.",
        ],
      },
      {
        title: "Why is there a separate tenant list?",
        text: [
          "The address says `acme`. But is Acme a real customer? Did they pay? The list answers that. It holds the name, slug, status and strategy of each tenant. It is separate from your app data, because the library must read it **before** it knows the tenant.",
        ],
      },
      {
        title: "Why are slugs so strict?",
        text: [
          "A slug can become a database name, such as `tenant_acme`. Databases protect **values** in a query, but not **names**. So a slug like `acme; DROP DATABASE` would be dangerous. With only `a-z`, `0-9` and `_`, no attack fits in.",
        ],
      },
      {
        title: "Which resolver should you choose?",
        text: [
          "`subdomain` is common for online products: `acme.myapp.com`. `domain` is for customers with their own address. `path` needs no DNS setup. `header` fits calls between your own servers. Any client can send a header, so don't trust it from the public internet.",
        ],
      },
    ],
  },

  "tenant-express": {
    why: [
      "tenant-core works with any framework, so it knows little about Express. This package adds two small helpers for Express apps. They matter when you wire the parts yourself.",
    ],
    use: [
      "You build your own `TenantManager` and need a middleware for it.",
      "You want `getCurrentTenant()` as a plain function, without importing your `tenant.js`.",
    ],
    skip: ["You use `createTenant()`. It already gives you `tenant.middleware()` and `tenant.current()`."],
    where: [
      "Add it with `app.use()` before the routes that need a tenant. Use this one **or** `tenant.middleware()`, never both. Two middlewares read the tenant twice for every request.",
    ],
    theory: [
      {
        title: "What is a middleware?",
        text: [
          "A middleware is a function that runs before your route. Think of a security desk in an office. Every visitor passes it. The desk can stop a visitor, or give them a badge and let them in.",
          "Order matters. Express runs middlewares from top to bottom. A route above the tenant middleware has no tenant.",
        ],
      },
      {
        title: "Why 401 and 403?",
        text: [
          "**401** means: I don't know which tenant this is. **403** means: I know this tenant, but it may not enter now. A customer who stopped paying gets 403, and their data stays safe.",
        ],
      },
      {
        title: "Tenant first or login first?",
        text: [
          "Often the tenant comes first. Your login can then search for the user inside that tenant. If your login token names the tenant, do the login first and use your own resolver function.",
          "In both cases, check that the user belongs to the tenant. A user of Acme can type `globex.myapp.com` in the browser.",
        ],
      },
    ],
  },

  "tenant-mongoose": {
    why: [
      "With Mongoose you write `User.find()` in many files. In a shared database, that returns the users of **all** customers. You need `{ tenantId }` in every call, and you will forget one.",
      "This package adds the filter inside the model. You keep writing `User.find()`. It returns only the current tenant's users.",
    ],
    use: [
      "Your app has Mongoose models, or you plan to use them.",
      "You need validation, hooks or `populate()`.",
    ],
    skip: [
      "You use the native MongoDB driver. See [tenant-mongodb](/docs/tenant-mongodb).",
      "A model is the same for everyone, such as a list of countries. Leave the plugin off that model.",
    ],
    where: [
      "Add one line to each schema: `schema.plugin(tenantIdPlugin)`. Do it **before** `mongoose.model()`. Mongoose ignores plugins that you add later.",
    ],
    how: [
      "The plugin adds a required `tenantId` field to the schema.",
      "Before each query, it reads the current tenant from tenant-core.",
      "It adds `{ tenantId }` to the filter. On save, it writes the `tenantId`.",
      "No tenant? It throws an error, and nothing is read or saved.",
    ],
    theory: [
      {
        title: "What is a Mongoose plugin?",
        text: [
          "Mongoose lets you run code before an action. This is called a **hook**. A plugin is a bundle of hooks and fields that you add to a schema. This plugin uses hooks to change the filter before MongoDB sees it.",
          "This also explains the gaps. Raw `Model.collection.find()` skips Mongoose, so no hook runs and no filter is added.",
        ],
      },
      {
        title: "Why throw an error without a tenant?",
        text: [
          "Returning everything is dangerous. Returning nothing hides the mistake, and you search for hours. An error is loud and safe. It tells you that the code ran outside a request.",
        ],
      },
      {
        title: "Indexes: put tenantId first",
        text: [
          "Every query now has `tenantId` in its filter. So an index should start with it, such as `{ tenantId: 1, status: 1 }`. Think of a phone book sorted by city first, then by name. You open the right city and read only that part.",
        ],
      },
      {
        title: "Plugin or useTenantModel?",
        text: [
          "The plugin is for one shared database. `useTenantModel` opens a separate database per tenant. The second way gives more separation. But each tenant then has its own connections, so it does not fit thousands of tenants.",
        ],
      },
    ],
  },

  "tenant-mongodb": {
    why: [
      "Not every app needs Mongoose. With the native driver you talk to collections directly. But nothing adds a tenant filter there, and nothing creates a database for a new customer.",
      "This adapter does both. `tenant.db()` filters by tenant. With the `database` strategy, `addTenant()` also prepares the tenant's own database.",
    ],
    use: [
      "You start a new app without Mongoose.",
      "You want one MongoDB database per tenant.",
      "You may move to PostgreSQL or MySQL later.",
    ],
    skip: ["You only use Mongoose models in one shared database. [tenant-mongoose](/docs/tenant-mongoose) is enough."],
    where: [
      "In `tenant.js`, as the `adapter` option of `createTenant()`. In your routes you use `tenant.db('users')`, not the adapter.",
    ],
    how: [
      "`createMongoAdapter()` stores your settings. It connects on first use, not at once.",
      "The tenant list is kept in the main database.",
      "`tenant.db('users')` reads the current tenant and picks the right database.",
      "It adds `tenantId` to every filter and every new document.",
    ],
    theory: [
      {
        title: "Why is there no schema strategy?",
        text: [
          "In SQL, a schema is a named group of tables inside a database. MongoDB has only databases and collections, with no level between them. So you choose: share collections, or give each tenant a database.",
        ],
      },
      {
        title: "Why are migrations \"external\"?",
        text: [
          "MongoDB does not fix the shape of a document. You can save a new field without changing a table. Sometimes you still need to change old documents. Use a tool such as `migrate-mongo` for that.",
        ],
      },
      {
        title: "When you leave tenant.db()",
        text: [
          "For joins and reports you need native queries. The adapter can't see inside those. With shared collections, add the tenant with `adapter.scope()`. Be careful with `$lookup`: it reads another collection, and that part needs its own tenant filter.",
        ],
      },
    ],
  },

  "tenant-storage-mongodb": {
    why: [
      "When a request arrives for `acme`, the library must check that Acme exists and is active. So the list of tenants must be saved somewhere. This package saves it in MongoDB.",
      "Think of the reception desk of an office building. It has a list of the companies inside. It does not keep their files.",
    ],
    use: ["You use Mongoose without an adapter, as in the [Quick Start](/docs/quick-start)."],
    skip: [
      "You use `createMongoAdapter()`. The storage is already inside.",
      "Your app runs on SQL. Use a SQL adapter or [tenant-storage-prisma](/docs/tenant-storage-prisma).",
    ],
    where: [
      "In `tenant.js`, as the `storage` option. You never call it in your routes. Use `tenant.addTenant()` and `tenant.getTenant()` there.",
    ],
    how: [
      "`addTenant()` checks the slug and saves a document in `tenants`.",
      "The middleware reads that list on each request.",
      "Changes count from the next request. A paused tenant then gets 403.",
    ],
    theory: [
      {
        title: "Tenant list and app data are different things",
        text: [
          "The list belongs to **you**, the owner of the app. App data belongs to your customers. The list has no tenant filter, because it describes the tenants themselves. So protect every route that changes it.",
        ],
      },
      {
        title: "Why are unique indexes needed?",
        text: [
          "Two people sign up as `acme` in the same second. The app asks twice: is `acme` free? Both times the answer is yes. This is called a **race condition**. Checks in your code can't stop it. Only the database can, because it handles the writes. The unique index accepts one and refuses the other.",
        ],
      },
    ],
  },

  "tenant-postgres": {
    why: [
      "PostgreSQL gives you three ways to keep customers apart. But setting them up by hand is a lot of work: create schemas, run migrations in each one, and choose the right one for every query.",
      "This adapter does that work. You name the strategy, and it creates and finds the right place for each tenant.",
    ],
    use: [
      "You use PostgreSQL with plain SQL or `tenant.db()`.",
      "You want one schema per tenant. PostgreSQL is a good fit for that.",
    ],
    skip: ["You use Prisma. See [tenant-prisma](/docs/tenant-prisma)."],
    where: [
      "In `tenant.js`, as the `adapter` option. Your migration files go in a folder such as `migrations/`. Run `migrateAll()` when you deploy.",
    ],
    how: [
      "`addTenant()` saves the tenant. For `schema` or `database`, it also creates `tenant_acme`.",
      "`migrate()` runs your `.sql` files for that tenant.",
      "`tenant.db()` picks the right table for the current tenant.",
      "`deleteTenant()` removes the tenant. For `schema` and `database`, it also **drops all its data**. Make a backup first.",
    ],
    theory: [
      {
        title: "What is a schema in PostgreSQL?",
        text: [
          "A database is a cupboard, and a schema is a drawer in it. Every new database has one drawer, called `public`. The adapter adds one per tenant. Two drawers can both hold a table called `users`, and they never mix.",
          "PostgreSQL uses a setting called `search_path` to know which drawer to open. `switchTo()` gives you a pool where it is already set. So `SELECT * FROM invoices` reads the right table.",
        ],
      },
      migrationTheory,
      jsonTheory,
      poolTheory("the `pg` driver", "Each `database` tenant has its own pool. With 50 of them, your app can open 500 connections. Check the limit of your server before you choose `database` for many tenants."),
    ],
  },

  "tenant-mysql": {
    why: [
      "Many Node.js apps run on MySQL. It has no schemas inside a database, so advice written for PostgreSQL does not fit. You need clear choices that work on MySQL.",
      "This adapter offers two: shared tables with a `tenant_id`, or one database per tenant. It creates the databases and runs your migrations.",
    ],
    use: [
      "You use MySQL with plain SQL or `tenant.db()`.",
      "You want a separate MySQL database for some customers.",
    ],
    skip: [
      "You use Prisma. See [tenant-prisma](/docs/tenant-prisma).",
      "You need one schema per tenant. Use PostgreSQL or SQL Server.",
    ],
    where: [
      "In `tenant.js`, as the `adapter` option. Your migration files go in a folder such as `migrations/`. Run `migrateAll()` when you deploy.",
    ],
    how: [
      "`addTenant()` saves the tenant. For `database`, it also creates the database `tenant_acme`.",
      "`migrate()` runs your `.sql` files for that tenant.",
      "`tenant.db()` picks the right table for the current tenant.",
      "`deleteTenant()` removes the tenant. For `database`, it also **drops all its data**. Make a backup first.",
    ],
    theory: [
      {
        title: "Why is schema the same as database in MySQL?",
        text: [
          "In MySQL, `CREATE SCHEMA` and `CREATE DATABASE` do the same thing. There is no smaller group inside a database. So the adapter does not offer `schema`. Offering it under another meaning would confuse you later.",
        ],
      },
      migrationTheory,
      {
        title: "A failed migration can stop halfway",
        text: [
          "MySQL saves every `CREATE TABLE` or `ALTER TABLE` at once. It can't undo them as a group. If the second command in a file fails, the first one stays. So put **one change in each file**. Then you always know what ran.",
        ],
      },
      jsonTheory,
      poolTheory("the `mysql2` driver", "You can change it in the URL, with `?connectionLimit=20`. Each `database` tenant has its own pool, so many tenants need many connections."),
    ],
  },

  "tenant-sqlserver": {
    why: [
      "Many companies already run Microsoft SQL Server. It supports schemas and separate databases, but its SQL differs from PostgreSQL and MySQL. This adapter knows those differences.",
      "You write the same `tenant.js` as on other databases. The adapter creates schemas or databases and runs your migrations.",
    ],
    use: [
      "Your company or your customer uses SQL Server.",
      "You use plain SQL with the `mssql` driver, or `tenant.db()`.",
    ],
    skip: ["You are free to choose a database and don't have SQL Server yet. Compare them in [Database Support](/docs/database-support)."],
    where: [
      "In `tenant.js`, as the `adapter` option. Your migration files go in a folder such as `migrations/`. Run `migrateAll()` when you deploy.",
    ],
    how: [
      "`addTenant()` saves the tenant. For `schema` or `database`, it also creates `tenant_acme`.",
      "`migrate()` runs your `.sql` files for that tenant.",
      "`tenant.db()` picks the right table for the current tenant.",
      "`deleteTenant()` removes the tenant. For `schema` and `database`, it also **drops all its data**. Make a backup first.",
    ],
    theory: [
      {
        title: "What is a schema in SQL Server?",
        text: [
          "A database is a cupboard, and a schema is a drawer in it. The normal drawer is called `dbo`. The adapter adds one per tenant, such as `tenant_acme`.",
          "PostgreSQL can point a connection at one drawer. SQL Server has no such setting per connection. So in your own SQL, write the drawer's name: `[tenant_acme].[invoices]`.",
        ],
      },
      migrationTheory,
      jsonTheory,
      poolTheory("the `mssql` driver", "Schema tenants share the main pool. Each `database` tenant has its own pool, so many of them need many connections."),
    ],
  },

  "tenant-prisma": {
    why: [
      "`prisma.user.findMany()` returns the users of **all** customers. You need `where: { tenantId }` in every call. TypeScript does not warn you when it is missing.",
      "This package gives you a second client, `db`. You use it like Prisma. It adds the tenant to every query.",
    ],
    use: [
      "Your app uses Prisma 5, 6 or 7.",
      "You want to keep your Prisma models and relations.",
    ],
    skip: [
      "You don't use Prisma. A [database adapter](/docs/database-support) is a better fit.",
      "Your code is mostly raw SQL. The filter does not reach `$queryRaw`.",
    ],
    where: [
      "In `db.js`. Export two clients: `db` for app data and `prisma` for the tenant list. In your routes, import `db` only.",
    ],
    how: [
      "You call `db.user.findMany()`.",
      "The package reads the current tenant from tenant-core.",
      "It adds `tenantId` to `where`, or to `data` when you create a record.",
      "Prisma sends the query. Without a tenant, it throws and sends nothing.",
    ],
    theory: [
      {
        title: "Why two clients?",
        text: [
          "To find Acme in the tenant list, the library needs a query **before** it knows the tenant. A filtered client would refuse that. So the plain `prisma` client reads the list, and the filtered `db` client reads everything else.",
          "The plain client sees all customers. Import it in as few files as possible.",
        ],
      },
      {
        title: "Knowing an id is not enough",
        text: [
          "An id appears in addresses, emails and screenshots. If your app returns any record by its id, a user can change the number and see another customer's order. This common mistake is called **IDOR** (insecure direct object reference). `db` also filters reads by id, so a foreign id gives `null`.",
        ],
      },
      {
        title: "Why is raw SQL not filtered?",
        text: [
          "Prisma passes `$queryRaw` to the database as plain text. Adding a filter to any SQL text is not reliable. A wrong guess would leak data. So the rule is clear: raw SQL is yours, and you add `\"tenantId\"` yourself.",
        ],
      },
      {
        title: "Indexes: put tenantId first",
        text: [
          "Every query filters by `tenantId`. So start your indexes with it, such as `@@index([tenantId, status])`. The database then reads only one customer's rows.",
        ],
      },
    ],
  },

  "tenant-storage-prisma": {
    why: [
      "The library must know your customers before it can filter anything. So it needs a saved list of tenants. If your app uses Prisma, that list should be in the same database, with the same client and the same migrations.",
    ],
    use: ["You use [tenant-prisma](/docs/tenant-prisma). The two packages belong together."],
    skip: [
      "You use `createPostgresAdapter()`, `createMysqlAdapter()` or `createSqlServerAdapter()`. They keep the list themselves.",
      "Your app runs on Mongoose. Use [tenant-storage-mongodb](/docs/tenant-storage-mongodb).",
    ],
    where: [
      "In `tenant.js`, as the `storage` option. Give it the plain `prisma` client, not the filtered `db` client.",
    ],
    how: [
      "You copy the tenant tables into your `schema.prisma`.",
      "`addTenant()` writes a row in `tenants`.",
      "The middleware reads that table on each request, to find the tenant and its status.",
    ],
    theory: [
      {
        title: "Why do you copy the tables yourself?",
        text: [
          "Prisma builds its client from **your** `schema.prisma`. A package can't add tables to it from outside. Copying them once keeps you in control. You see every table, and your own migrations create them.",
        ],
      },
      {
        title: "Why do audit logs stay after a delete?",
        text: [
          "An audit log answers: who did what, and when? That question often comes **after** a customer is gone. So the library keeps the log. The table grows over time, so plan how long you keep old rows.",
        ],
      },
      {
        title: "Two sign-ups in the same second",
        text: [
          "Two requests ask for the slug `acme` at once. Both see that it is free. This is called a **race condition**. The unique column in the database accepts one row and refuses the other.",
        ],
      },
    ],
  },
} satisfies Record<string, AboutPage>;

export type PageName = keyof typeof pages;
export const about: Record<PageName, AboutPage> = pages;
