import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import Stripe from 'stripe';
import { loadStore, saveStore, snapshot } from './store.js';

const app = express(); const port = Number(process.env.PORT || 4242);
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const appUrl = process.env.APP_URL || 'http://localhost:5173'; const store = await loadStore();
const money = value => Number(Number(value).toFixed(2));
const memberFor = id => store.members.find(member => member.id === id);
const cardFor = id => store.cards.find(card => card.memberId === id);
const persist = async () => { await saveStore(store); return snapshot(store); };
const config = () => ({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET), mode: stripe ? 'stripe-sandbox-ready' : 'local-demo' });
function contribute({ memberId, amount, stripeSessionId }) { const member = memberFor(memberId); const value = money(amount); if (!member || !Number.isFinite(value) || value <= 0) throw new Error('Choose a member and positive contribution.'); if (stripeSessionId && store.processedStripeSessions.includes(stripeSessionId)) return; member.contributed = money(member.contributed + value); if (stripeSessionId) store.processedStripeSessions.push(stripeSessionId); }
function simulatePayment({ memberId, merchant, amount, category }) {
  const member = memberFor(memberId), card = cardFor(memberId), value = money(amount), state = snapshot(store);
  if (!member || !card || !merchant?.trim() || !Number.isFinite(value) || value <= 0) throw new Error('Choose a card, merchant, and valid amount.');
  const payment = { id: crypto.randomUUID(), memberId, merchant: merchant.trim().slice(0, 80), amount: value, category: category || 'Other', createdAt: 'Just now' };
  if (card.status !== 'active') payment.status = 'declined', payment.reason = 'Card is frozen';
  else if (!card.allowedCategories.includes(payment.category)) payment.status = 'declined', payment.reason = 'Category blocked by card rule';
  else if (value > card.perTransactionLimit) payment.status = 'declined', payment.reason = 'Over per-transaction limit';
  else if (state.cards.find(item => item.memberId === memberId).spentToday + value > card.dailyLimit) payment.status = 'declined', payment.reason = 'Over daily card limit';
  else if (value > state.group.poolBalance) payment.status = 'declined', payment.reason = 'Insufficient group pool';
  else if (value >= state.group.approvalAmount) payment.status = 'requires_approval', payment.approvals = [];
  else payment.status = 'captured';
  store.cardPayments.unshift(payment); return payment;
}

app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(400).json({ error: 'Webhook signing is not configured.' });
  try { const event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET); if (event.type === 'checkout.session.completed' && event.data.object.metadata?.jointly_type === 'contribution') { const session = event.data.object; contribute({ memberId: session.metadata.member_id, amount: (session.amount_total || 0) / 100, stripeSessionId: session.id }); await persist(); } return res.json({ received: true }); } catch (error) { return res.status(400).json({ error: `Webhook verification failed: ${error.message}` }); }
});
app.use(cors()); app.use(express.json());
app.get('/api/config', (_req, res) => res.json(config())); app.get('/api/app', (_req, res) => res.json(snapshot(store)));
app.post('/api/contributions', async (req, res) => { try { contribute(req.body); return res.status(201).json(await persist()); } catch (error) { return res.status(422).json({ error: error.message }); } });
app.post('/api/stripe/contribution-checkout', async (req, res) => { if (!stripe) return res.status(409).json({ error: 'Add STRIPE_SECRET_KEY to .env, then restart the API.' }); try { const amount = money(req.body.amount), member = memberFor(req.body.memberId); if (!member || !Number.isFinite(amount) || amount <= 0) throw new Error('Choose a member and valid amount.'); const session = await stripe.checkout.sessions.create({ mode: 'payment', payment_method_types: ['card'], line_items: [{ price_data: { currency: 'usd', product_data: { name: `Jointly contribution — ${store.group.name}` }, unit_amount: Math.round(amount * 100) }, quantity: 1 }], metadata: { jointly_type: 'contribution', member_id: member.id }, success_url: `${appUrl}/?checkout=success`, cancel_url: `${appUrl}/?checkout=cancel` }); return res.status(201).json({ url: session.url }); } catch (error) { return res.status(error.statusCode || 422).json({ error: error.message }); } });
app.post('/api/card-payments', async (req, res) => { try { const payment = simulatePayment(req.body); return res.status(201).json({ payment, app: await persist() }); } catch (error) { return res.status(422).json({ error: error.message }); } });
app.post('/api/card-payments/:id/approve', async (req, res) => { const payment = store.cardPayments.find(item => item.id === req.params.id); if (!payment) return res.status(404).json({ error: 'Payment not found.' }); if (payment.status !== 'requires_approval') return res.status(409).json({ error: 'This payment cannot be approved.' }); if (payment.amount > snapshot(store).group.poolBalance) return res.status(409).json({ error: 'The group pool no longer covers this payment.' }); payment.status = 'captured'; payment.approvedBy = 'Helen Yin'; return res.json(await persist()); });
app.post('/api/cards/:memberId/toggle-freeze', async (req, res) => { const card = cardFor(req.params.memberId); if (!card) return res.status(404).json({ error: 'Card not found.' }); card.status = card.status === 'active' ? 'frozen' : 'active'; return res.json(await persist()); });
app.listen(port, () => console.log(`Jointly API listening at http://localhost:${port}`));
