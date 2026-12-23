// app.js — Express routes (no SQL, nothing PostgreSQL-specific)
import express from 'express';

export function createApp(tenant) {
  const app = express();
  app.use(express.json());

  // Create a tenant (company). No tenant exists yet, so this comes first.
  app.post('/tenants', async (req, res) => {
    try {
      const created = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
      res.status(201).json({ name: created.name, slug: created.slug });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // After this line every request knows its tenant
  app.use(tenant.middleware());

  app.post('/users', async (req, res) => {
    const user = await tenant.db('users').insert({ name: req.body.name, email: req.body.email });
    res.status(201).json({ name: user.name, email: user.email });
  });

  app.get('/users', async (req, res) => {
    const users = await tenant.db('users').find({}, { sort: { name: 1 } });
    res.json(users.map((u) => ({ name: u.name, email: u.email })));
  });

  return app;
}
