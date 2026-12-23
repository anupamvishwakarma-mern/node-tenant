// models.js — your Mongoose models
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
});
userSchema.plugin(tenantIdPlugin); // every query sees only the current tenant's data

export const User = mongoose.model('User', userSchema);

// Invoices are kept when their tenant is deleted (needed for accounting)
const invoiceSchema = new mongoose.Schema({ amount: Number });
invoiceSchema.plugin(tenantIdPlugin, { deleteWithTenant: false });
export const Invoice = mongoose.model('Invoice', invoiceSchema);

// Admin-only log: may also be queried without a tenant
const adminLogSchema = new mongoose.Schema({ action: String });
adminLogSchema.plugin(tenantIdPlugin, { strict: false });
export const AdminLog = mongoose.model('AdminLog', adminLogSchema);
