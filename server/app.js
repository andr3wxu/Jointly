import express from 'express';
import Stripe from 'stripe';
import { AppError, amountToCents, findGroup, snapshot, createGroup, updateGroup, colorSuggestion, updateRules, updateCard, addContribution, simulatePayment, decidePayment, requestCorrection, decideCorrection, addManualExpense, deleteManualExpense, recordSettlement } from '../shared/model.js';

export function createApp({ repository, currentUserId = 'helen', secretKey = '', webhookSecret = '', appUrl = 'http://localhost:5173', mobileAppUrl = 'jointly://checkout-result', stripeClient } = {}) {
  // This app intentionally runs against sandbox keys only.
  const testKey = /^(sk|rk)_test_/.test(secretKey);
  const stripe = stripeClient || (testKey ? new Stripe(secretKey) : null);
  const app = express();

  app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res, next) => {
    if (!stripe || !webhookSecret) return res.status(409).json({ error: 'Webhook signing is not configured.' });
    let event;
    try { event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], webhookSecret); }
    catch { return res.status(400).json({ error: 'Webhook signature verification failed.' }); }
    if (event.livemode) return res.status(400).json({ error: 'Only test events are supported.' });
    try {
      if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
        const session = event.data.object;
        if (!session.livemode && session.payment_status === 'paid' && session.metadata?.jointly_type === 'contribution') {
          await repository.change(state => {
            if (state.processedStripeSessions.includes(session.id)) return;
            const expected = state.checkoutSessions.find(item => item.id === session.id);
            if (!expected) return; // Do not credit unrelated Checkout sessions in this Stripe account.
            if (session.currency !== 'usd' || session.amount_total !== expected.amountCents || session.metadata.group_id !== expected.groupId || session.metadata.member_id !== expected.userId) throw new AppError('Checkout details do not match the contribution.', 400);
            addContribution(state, expected.userId, expected.groupId, expected.amountCents, { sessionId: session.id, source: 'stripe-test' });
          });
        }
      }
      res.json({ received: true });
    } catch (error) { next(error); }
  });

  app.use(express.json({ limit: '32kb' }));
  app.use('/api', (req, res, next) => {
    // A server-selected local demo identity. Never trust a member/user ID from the browser.
    req.userId = currentUserId;
    res.set('Cache-Control', 'no-store');
    if (['POST', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin && req.headers.origin !== new URL(appUrl).origin) return res.status(403).json({ error: 'Origin not allowed.' });
    next();
  });
  const stateFor = req => snapshot(repository.read(), req.userId);
  const change = (operation, status = 200) => async (req, res) => {
    const result = await repository.change(state => operation(state, req));
    res.status(status).json({ app: stateFor(req), result });
  };
  app.get('/api/app', (req, res) => res.json(stateFor(req)));
  app.get('/api/config', (_req, res) => res.json({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(webhookSecret), checkoutReady: Boolean(stripe && webhookSecret), identityMode: 'local-demo' }));
  app.post('/api/groups', change((state, req) => createGroup(state, req.userId, req.body), 201));
  app.get('/api/groups/suggested-color', (req, res) => res.json(colorSuggestion(repository.read(), req.userId, String(req.query.memberIds || '').split(',').filter(Boolean))));
  app.patch('/api/groups/:groupId', change((state, req) => updateGroup(state, req.userId, req.params.groupId, req.body)));
  app.patch('/api/groups/:groupId/rules', change((state, req) => updateRules(state, req.userId, req.params.groupId, req.body)));
  app.patch('/api/cards/:cardId', change((state, req) => updateCard(state, req.userId, req.params.cardId, req.body)));
  app.post('/api/card-payments', change((state, req) => simulatePayment(state, req.userId, req.body), 201));
  app.post('/api/card-payments/:paymentId/decision', change((state, req) => {
    const payment = decidePayment(state, req.userId, req.params.paymentId, req.body.decision);
    return { status: payment.status, reason: payment.reason }; // Never return another person's cardId.
  }));
  app.post('/api/card-payments/:paymentId/correction', change((state, req) => requestCorrection(state, req.userId, req.params.paymentId, req.body), 201));
  app.post('/api/card-payments/:paymentId/correction/decision', change((state, req) => {
    const correction = decideCorrection(state, req.userId, req.params.paymentId, req.body.decision);
    return { status: correction.status, reason: correction.reason };
  }));
  app.post('/api/groups/:groupId/manual-expenses', change((state, req) => {
    const payment = addManualExpense(state, req.userId, req.params.groupId, req.body);
    return { id: payment.id, status: payment.status, amountCents: payment.amountCents, merchant: payment.merchant };
  }, 201));
  app.delete('/api/manual-expenses/:paymentId', change((state, req) => deleteManualExpense(state, req.userId, req.params.paymentId)));
  app.post('/api/groups/:groupId/settlements', change((state, req) => recordSettlement(state, req.userId, req.params.groupId, req.body), 201));
  app.post('/api/contributions', change((state, req) => addContribution(state, req.userId, req.body.groupId, amountToCents(req.body.amount)), 201));

  app.post('/api/stripe/contribution-checkout', async (req, res) => {
    if (!stripe || !webhookSecret) throw new AppError('Configure the test key and webhook listener to use Checkout.', 409);
    const group = findGroup(repository.read(), req.userId, req.body.groupId);
    const amountCents = amountToCents(req.body.amount);
    const mobileReturn = req.body.returnTo === 'mobile';
    const returnBase = mobileReturn ? mobileAppUrl : `${appUrl}/`;
    const returnSeparator = returnBase.includes('?') ? '&' : '?';
    const session = await stripe.checkout.sessions.create({
      mode: 'payment', payment_method_types: ['card'],
      line_items: [{ price_data: { currency: 'usd', product_data: { name: `Jointly — ${group.name} wallet contribution` }, unit_amount: amountCents }, quantity: 1 }],
      metadata: { jointly_type: 'contribution', group_id: group.id, member_id: req.userId },
      success_url: `${returnBase}${returnSeparator}checkout=success&group=${encodeURIComponent(group.id)}`,
      cancel_url: `${returnBase}${returnSeparator}checkout=cancel&group=${encodeURIComponent(group.id)}`,
    });
    if (session.livemode) throw new AppError('Only test Checkout sessions are supported.', 400);
    await repository.change(state => state.checkoutSessions.push({ id: session.id, userId: req.userId, groupId: group.id, amountCents }));
    res.status(201).json({ url: session.url });
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use((error, _req, res, _next) => res.status(error.status || error.statusCode || 500).json({ error: error.status || error.type?.startsWith('Stripe') ? error.message : 'Could not save this change. Please try again.' }));
  return app;
}
