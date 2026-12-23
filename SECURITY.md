# Security

node-tenant keeps the data of different customers (tenants) apart, and `@node-tenant/ai` keeps an AI model away from your database. A bug that breaks either promise is a security problem.

## Report a problem privately

**Do not open a public issue.** Use GitHub's private report instead:

👉 [https://github.com/anupamvishwakarma-mern/node-tenant/security/advisories/new](https://github.com/anupamvishwakarma-mern/node-tenant/security/advisories/new) (Security tab → **Report a vulnerability**)

Please include:

- the package and version (`npm ls @node-tenant/tenant-core @node-tenant/ai`)
- your database and ORM
- the smallest code that shows the problem, and what one tenant could see or change that it should not

Do not send real customer data, API keys or passwords.

## What counts

- One tenant can read, change or delete another tenant's data.
- A request runs without a tenant when the docs say it is refused.
- `@node-tenant/ai`: the AI gets a field, row or knowledge passage it should not (hidden field, redacted value, another tenant), or runs a query or a write that the gateway should have refused.
- Organization admin switching works for someone who is not an admin of that organization.

## Supported versions

| Package | Supported |
|---|---|
| `@node-tenant/tenant-core` and the other released packages | The latest published version |
| `@node-tenant/ai` | The latest beta (`npm install @node-tenant/ai@beta`) |

Fixes go into a new version. You will be credited in the release notes unless you ask not to be.
