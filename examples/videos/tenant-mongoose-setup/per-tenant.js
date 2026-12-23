// per-tenant.js — strategy 'database': every tenant gets its own database
import mongoose from 'mongoose';
import { createConnectionPool, useTenantModel } from '@node-tenant/tenant-mongoose';

// tenant_acme, tenant_globex, ... one cached connection per tenant
const getConnection = createConnectionPool(process.env.MONGO_URI);

const userSchema = new mongoose.Schema({ name: String, email: String });

// Call it inside a request (after tenant.middleware())
export function getUserModel() {
  return useTenantModel('User', userSchema, getConnection);
}
