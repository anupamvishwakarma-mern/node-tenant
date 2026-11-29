// app.js — Express routes. Database switch karne par is file me KOI change nahi.
import express from 'express';

export function createApp(tenant) {
  const app = express();
  app.use(express.json());

  // Naya tenant (company) banao — is route ko tenant ki zarurat nahi
  app.post('/tenants', async (req, res) => {
    try {
      const created = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
      res.status(201).json({ name: created.name, slug: created.slug });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Ek line — iske baad har route me tenant subdomain se pehchana jayega
  app.use(tenant.middleware());

  // Current tenant me naya user banao
  app.post('/users', async (req, res) => {
    const user = await tenant.db('users').insert({ name: req.body.name, email: req.body.email });
    res.status(201).json({ name: user.name, email: user.email });
  });

  // Sirf current tenant ke users milenge
  app.get('/users', async (req, res) => {
    const users = await tenant.db('users').find({}, { sort: { name: 1 } });
    res.json(users.map((u) => ({ name: u.name, email: u.email })));
  });

  return app;
}
