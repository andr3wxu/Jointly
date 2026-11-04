import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import Stripe from 'stripe';
import { loadStore, saveStore, snapshot } from './store.js';

const app = express();
const port = Number(process.env.PORT || 4242);
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const appUrl = process.env.APP_URL || 'http://localhost:5173';
const store = await loadStore();

const memberFor = (id) => store.members.find(member => member.id === id);
const money = (value) => Number(Number(value).toFixed(2));
const persist = async () => { await saveStore(store); return snapshot(store); };
const config = () => ({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET), mode: stripe ? 'stripe-sandbox-ready' : 'local-demo' });

function addContribution({ memberId, amount, stripeSessionId = null }) {
  const member = memberFor(memberId);
  if (!member) throw new Error('Select a valid group member.');
  const value = money(amount);
  if (!Number.isFinite(value) || value <= 0) throw new Error('Enter a positive contribution amount.');
  if (stripeSessionId && store.processedStripeSessions.includes(stripeSessionId)) return false;
  member.contributed = money(member.contributed + value);
  if (stripeSessionId) store.processedStripeSessions.push(stripeSessionId);
  return true;
}

app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(400).json({ error: 'Webhook signing is not configured.' });
  try {
    const event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      if (session.metadata?.jointly_type === 'contribution') {
        addContribution({ memberId: session.metadata.member_id, amount: (session.amount_total || 0) / 100, stripeSessionId: session.id });
        await persist();
      }
    }
    console.info(`Received Stripe event: ${event.type}`);
    return res.json({ received: true });
  } catch (error) { return res.status(400).json({ error: `Webhook verification failed: ${error.message}` }); }
});

app.use(cors());
app.use(express.json());
app.get('/api/config', (_req, res) => res.json(config()));
app.get('/api/app', (_req, res) => res.json(snapshot(store)));

app.post('/api/contributions', async (req, res) => {
  try { addContribution(req.body); return res.status(201).json(await persist()); }
  catch (error) { return res.status(422).json({ error: error.message }); }
});

app.post('/api/stripe/contribution-checkout', async (req, res) => {
  if (!stripe) return res.status(409).json({ error: 'Add STRIPE_SECRET_KEY to .env, then restart the API.' });
  try {
    const member = memberFor(req.body.memberId); const amount = money(req.body.amount);
    if (!member || !Number.isFinite(amount) || amount <= 0) return res.status(422).json({ error: 'Choose a member and valid amount.' });
    const session = await stripe.checkout.sessions.create({
      mode: 'payment', payment_method_types: ['card'],
      line_items: [{ price_data: { currency: 'usd', product_data: { name: `Jointly contribution — ${store.group.name}` }, unit_amount: Math.round(amount * 100) }, quantity: 1 }],
      metadata: { jointly_type: 'contribution', member_id: member.id },
      success_url: `${appUrl}/?checkout=success`, cancel_url: `${appUrl}/?checkout=cancel`
    });
    return res.status(201).json({ url: session.url });
  } catch (error) { return res.status(error.statusCode || 500).json({ error: error.message }); }
});

app.post('/api/requests', async (req, res) => {
  const amount = money(req.body.amount); const member = memberFor(req.body.requestedBy);
  if (!member || !req.body.merchant?.trim() || !Number.isFinite(amount) || amount <= 0) return res.status(422).json({ error: 'Merchant, amount, and member are required.' });
  store.requests.unshift({ id: crypto.randomUUID(), merchant: req.body.merchant.trim().slice(0, 80), amount, category: req.body.category || 'Other', requestedBy: member.id, status: 'pending', approvals: [member.id], createdAt: 'Just now' });
  return res.status(201).json(await persist());
});

app.post('/api/requests/:id/decision', async (req, res) => {
  const request = store.requests.find(item => item.id === req.params.id); const member = memberFor(req.body.memberId);
  if (!request || !member) return res.status(404).json({ error: 'Request or member not found.' });
  if (request.status !== 'pending') return res.status(409).json({ error: 'This request is already resolved.' });
  if (req.body.decision === 'decline') request.status = 'declined';
  else if (!request.approvals.includes(member.id)) { request.approvals.push(member.id); if (request.approvals.length >= store.group.approvalThreshold) request.status = 'approved'; }
  return res.json(await persist());
});

app.post('/api/requests/:id/complete', async (req, res) => {
  const request = store.requests.find(item => item.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'Spend request not found.' });
  if (request.status !== 'approved') return res.status(409).json({ error: 'Only approved requests can be marked paid.' });
  if (request.amount > snapshot(store).group.poolBalance) return res.status(409).json({ error: 'The group pool does not cover this expense.' });
  store.expenses.unshift({ id: crypto.randomUUID(), merchant: request.merchant, amount: request.amount, category: request.category, paidBy: 'pool', createdAt: 'Just now' });
  request.status = 'paid';
  return res.json(await persist());
});

app.listen(port, () => console.log(`Jointly API listening at http://localhost:${port}`));
