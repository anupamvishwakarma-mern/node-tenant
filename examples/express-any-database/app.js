// app.js — Express routes. Switching databases needs NO change in this file.
import express from 'express';

export function createApp(tenant) {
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

  // Create a new user in the current tenant
  app.post('/users', async (req, res) => {
    const user = await tenant.db('users').insert({ name: req.body.name, email: req.body.email });
    res.status(201).json({ name: user.name, email: user.email });
  });

  // Returns only the current tenant's users
  app.get('/users', async (req, res) => {
    const users = await tenant.db('users').find({}, { sort: { name: 1 } });
    res.json(users.map((u) => ({ name: u.name, email: u.email })));
  });

  return app;
}
