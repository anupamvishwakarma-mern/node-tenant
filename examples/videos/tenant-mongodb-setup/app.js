// app.js — Express routes (no database code here)
import express from 'express';
import { tenant } from './tenant.js';

export const app = express();
app.use(express.json());

// Create a tenant (company). This route needs no tenant.
app.post('/tenants', async (req, res) => {
  try {
    const { name, slug } = req.body;
    const created = await tenant.addTenant({ name, slug });
    res.status(201).json({ name: created.name, slug: created.slug });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// After this line every request knows its tenant (from the subdomain)
app.use(tenant.middleware());

app.post('/users', async (req, res) => {
  const { name, email } = req.body; // pick fields, never save req.body as-is
  const user = await tenant.db('users').insert({ name, email });
  res.status(201).json({ name: user.name, email: user.email });
});

app.get('/users', async (req, res) => {
  const users = await tenant.db('users').find({}, { sort: { name: 1 } });
  res.json(users.map((u) => ({ name: u.name, email: u.email })));
});
