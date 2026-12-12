// db.js — connects to MongoDB (all tenants share this one database)
import mongoose from 'mongoose';

const MONGO_URI = process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/my_tenant_app';
await mongoose.connect(MONGO_URI);
