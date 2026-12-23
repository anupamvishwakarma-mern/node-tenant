// db.js — one MongoDB connection, shared by every tenant
import mongoose from 'mongoose';

await mongoose.connect(process.env.MONGO_URI);
