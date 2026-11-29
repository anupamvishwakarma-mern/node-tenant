// server.js — Express app: tenant banao, user banao, users padho
import express from 'express';
import './db.js';
import { User } from './models.js';
import { tenant } from './tenant.js';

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

// Current tenant me naya user banao (tenantId apne aap lagega)
app.post('/users', async (req, res) => {
  const user = await User.create({ name: req.body.name, email: req.body.email });
  res.status(201).json({ name: user.name, email: user.email });
});

// Sirf current tenant ke users milenge
app.get('/users', async (req, res) => {
  res.json(await User.find({}, { _id: 0, name: 1, email: 1 }));
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
