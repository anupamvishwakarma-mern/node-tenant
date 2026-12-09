// server.js — starts the app (tenant.js picks the database)
import { createApp } from './app.js';
import { tenant } from './tenant.js';

const PORT = process.env.PORT ?? 3000;
createApp(tenant).listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
