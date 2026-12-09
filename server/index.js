import 'dotenv/config';
import { openStore } from './store.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 4242);
const repository = await openStore(process.env.JOINTLY_DATA_FILE);
const app = createApp({
  repository,
  currentUserId: process.env.JOINTLY_USER_ID || 'helen',
  secretKey: process.env.STRIPE_SECRET_KEY,
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  appUrl: (process.env.APP_URL || 'http://localhost:5173').trim().replace(/\/+$/, ''),
});
const server = app.listen(port, '127.0.0.1', () => console.log(`Jointly API: http://localhost:${port}`));
server.on('error', error => { console.error(`Unable to start Jointly API: ${error.code}`); process.exitCode = 1; });
