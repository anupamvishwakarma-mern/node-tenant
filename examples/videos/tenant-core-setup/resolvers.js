import { chainResolvers } from '@node-tenant/tenant-core';
import { tenant } from './tenant.js';

await tenant.addTenant({ name: 'Acme Corp', slug: 'acme' });

// Your own resolver: any function that returns { tenantId } or null
const API_KEYS = { key_123: 'acme' };
const fromApiKey = async (req) => {
  const t = await tenant.getTenant(API_KEYS[req.headers?.['x-api-key']] ?? '');
  return t ? { tenantId: t.id } : null;
};

// Try the subdomain first, then the API key
const resolve = chainResolvers(tenant.resolver, fromApiKey);
const who = async (req) => (await tenant.getTenant((await resolve(req))?.tenantId ?? ''))?.slug ?? null;

console.log(await who({ hostname: 'acme.myapp.com' }));
console.log(await who({ hostname: 'myapp.com', headers: { 'x-api-key': 'key_123' } }));
console.log(await who({ hostname: 'myapp.com' }));
