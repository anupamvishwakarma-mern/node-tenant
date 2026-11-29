// models.js — User model; tenantIdPlugin har user ko uske tenant se jod deta hai
import mongoose from 'mongoose';
import { tenantIdPlugin } from '@node-tenant/tenant-mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
});
userSchema.plugin(tenantIdPlugin); // har query apne aap sirf current tenant ka data dekhegi

export const User = mongoose.model('User', userSchema);
