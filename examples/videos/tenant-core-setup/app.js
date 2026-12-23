import express from 'express';
import { tenant } from './tenant.js';

export const app = express();
app.use(express.json());

// Admin routes: they run BEFORE the tenant middleware.
// In a real app, protect them with your own login.
app.post('/tenants', async (req, res) => {
  try {
    const t = await tenant.addTenant({ name: req.body.name, slug: req.body.slug });
    res.status(201).json({ slug: t.slug, status: t.status });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/tenants/:slug', async (req, res) => {
  const t = await tenant.getTenant(req.params.slug);
  if (!t) return res.status(404).json({ error: 'No such tenant' });
  const updated = await tenant.manager.updateTenant(t.id, { status: req.body.status });
  res.json({ slug: updated.slug, status: updated.status });
});

app.use(tenant.middleware());

app.get('/whoami', (req, res) => {
  const { slug, strategy } = tenant.current();
  res.json({ slug, strategy });
});

app.post('/notes', async (req, res) => {
  res.status(201).json(await tenant.db('notes').insert({ text: req.body.text }));
});

app.get('/notes', async (req, res) => {
  res.json(await tenant.db('notes').find({}, { sort: { text: 1 } }));
});
