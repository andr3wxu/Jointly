import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import Stripe from 'stripe';

const app = express();
const port = Number(process.env.PORT || 4242);
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

// This is intentionally an in-memory MVP ledger. Stripe is never its source of truth.
const ledger = {
  balance: 14235.34,
  transactions: [
    { id: 'tx_seed_1', merchant: 'Dinner at Sushi Saito', amount: 240, icon: '🍣', actor: 'Helen', kind: 'payment', time: 'Today · 18:40' },
    { id: 'tx_seed_2', merchant: 'Helen added funds', amount: 430, icon: '↥', actor: 'Helen', kind: 'topup', time: 'Today · 10:12' },
    { id: 'tx_seed_3', merchant: 'Bullet train to Kyoto', amount: 180, icon: '🎫', actor: 'Aayush', kind: 'payment', time: 'Today · 14:15' },
    { id: 'tx_seed_4', merchant: 'Hotel breakfast', amount: 65, icon: '🏨', actor: 'Aurora', kind: 'payment', time: 'Yesterday · 09:30' }
  ]
};

function publicLedger() {
  return { balance: ledger.balance, transactions: ledger.transactions };
}

function configuration() {
  return {
    stripeConfigured: Boolean(stripe),
    webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    mode: stripe ? 'stripe-sandbox-ready' : 'demo'
  };
}

app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(400).json({ error: 'Webhook signing is not configured.' });
  }
  const signature = req.headers['stripe-signature'];
  try {
    const event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
    // A real implementation would reconcile only the Issuing events needed by the product.
    console.info(`Received Stripe event: ${event.type}`);
    return res.json({ received: true });
  } catch (error) {
    return res.status(400).json({ error: `Webhook verification failed: ${error.message}` });
  }
});

app.use(cors());
app.use(express.json());

app.get('/api/config', (_req, res) => res.json(configuration()));
app.get('/api/ledger', (_req, res) => res.json(publicLedger()));

app.post('/api/ledger/topup', (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0) return res.status(422).json({ error: 'Enter a positive amount.' });
  ledger.balance += amount;
  ledger.transactions.unshift({
    id: crypto.randomUUID(), merchant: 'Helen added funds', amount, icon: '↥', actor: 'Helen', kind: 'topup', time: 'Just now'
  });
  return res.status(201).json(publicLedger());
});

app.post('/api/payments/simulate', (req, res) => {
  const amount = Number(req.body.amount || 42.5);
  const merchant = String(req.body.merchant || 'Card payment').slice(0, 80);
  if (!Number.isFinite(amount) || amount <= 0) return res.status(422).json({ error: 'Enter a positive payment amount.' });
  if (amount > ledger.balance) return res.status(409).json({ error: 'Payment declined: insufficient group balance.' });
  ledger.balance -= amount;
  ledger.transactions.unshift({ id: crypto.randomUUID(), merchant, amount, icon: '⌁', actor: 'Helen', kind: 'payment', time: 'Just now', stripe: stripe ? 'sandbox-pending' : 'demo' });
  return res.status(201).json({ ...publicLedger(), stripe: configuration() });
});

app.post('/api/stripe/bootstrap', async (_req, res) => {
  if (!stripe) return res.status(409).json({ error: 'Add STRIPE_SECRET_KEY to .env, then restart the API.' });
  try {
    const people = ['Helen Yin', 'Jessica Xu', 'Aayush Patel', 'Andrew Xu', 'Aurora Shi'];
    const cards = await Promise.all(people.map(async (name, index) => {
      const cardholder = await stripe.issuing.cardholders.create({
        type: 'individual', name, email: `${name.toLowerCase().replaceAll(' ', '.')}@example.test`, phone_number: `+1555555010${index}`,
        billing: { address: { line1: '123 Market Street', city: 'San Francisco', state: 'CA', postal_code: '94105', country: 'US' } }
      });
      const card = await stripe.issuing.cards.create({
        cardholder: cardholder.id, currency: 'usd', type: 'virtual',
        spending_controls: { spending_limits: [{ amount: 100000, interval: 'per_authorization' }], spending_limits_currency: 'usd' }
      });
      return { name, cardholderId: cardholder.id, cardId: card.id, last4: card.last4, status: card.status };
    }));
    return res.status(201).json({ cards });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message, code: error.code || null });
  }
});

app.listen(port, () => console.log(`Jointly API listening at http://localhost:${port}`));
