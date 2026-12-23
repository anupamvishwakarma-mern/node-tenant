// server.js — start the HTTP server
import { app } from './app.js';

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
