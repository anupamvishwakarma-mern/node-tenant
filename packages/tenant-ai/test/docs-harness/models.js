// models.js — User model; tenantIdPlugin links every user to its tenant
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
});
userSchema.plugin(tenantIdPlugin); // every query sees only the current tenant's data

export const User = mongoose.model('User', userSchema);
