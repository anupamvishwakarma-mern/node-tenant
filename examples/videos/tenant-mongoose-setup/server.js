// server.js — Express app
import express from 'express';
import './db.js';
import { User } from './models.js';
import { tenant } from './tenant.js';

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
  const { name, email } = req.body; // pick fields, never save req.body as-is
  const user = await User.create({ name, email });
  res.status(201).json({ name: user.name, email: user.email });
});

app.get('/users', async (req, res) => {
  res.json(await User.find({}, { _id: 0, name: 1, email: 1 }));
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
