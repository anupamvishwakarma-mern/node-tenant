// server.js — Express app: create tenants, create users, read users
import express from 'express';
import './db.js';
import { User } from './models.js';
import { tenant } from './tenant.js';

const app = express();
app.use(express.json());

// Create a new tenant (company) — this route needs no tenant
app.post('/tenants', async (req, res) => {
  try {
    const created = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
    res.status(201).json({ name: created.name, slug: created.slug });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// One line — after this, every route finds the tenant from the subdomain
app.use(tenant.middleware());

// Create a new user in the current tenant (tenantId is set for you)
app.post('/users', async (req, res) => {
  const user = await User.create({ name: req.body.name, email: req.body.email });
  res.status(201).json({ name: user.name, email: user.email });
});

// Returns only the current tenant's users
app.get('/users', async (req, res) => {
  res.json(await User.find({}, { _id: 0, name: 1, email: 1 }));
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
