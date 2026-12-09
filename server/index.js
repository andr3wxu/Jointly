import 'dotenv/config';
import { openStore } from './store.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 4242);
const host = process.env.HOST || '127.0.0.1';
const repository = await openStore(process.env.JOINTLY_DATA_FILE);
const app = createApp({
  repository,
  currentUserId: process.env.JOINTLY_USER_ID || 'helen',
  secretKey: process.env.STRIPE_SECRET_KEY,
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  appUrl: (process.env.APP_URL || 'http://localhost:5173').trim().replace(/\/+$/, ''),
  mobileAppUrl: (process.env.MOBILE_APP_URL || 'jointly://checkout-result').trim(),
});
const server = app.listen(port, host, () => console.log(`Jointly API: http://${host}:${port}`));
server.on('error', error => { console.error(`Unable to start Jointly API: ${error.code}`); process.exitCode = 1; });
