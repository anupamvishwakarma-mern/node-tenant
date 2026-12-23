// app.js — Express routes (no tenantId anywhere)
import express from 'express';
import { db } from './db.js';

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
    const user = await db.user.create({ data: { name: req.body.name, email: req.body.email } });
    res.status(201).json({ name: user.name, email: user.email });
  });

  app.get('/users', async (req, res) => {
    res.json(await db.user.findMany({ orderBy: { name: 'asc' }, select: { name: true, email: true } }));
  });

  return app;
}
