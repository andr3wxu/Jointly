import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Stripe from 'stripe';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';
import { DEFAULT_RULES, createGroup } from '../shared/model.js';

async function setup(t, options = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'jointly-api-'));
  const repository = await openStore(path.join(directory, 'ledger.json'));
  const app = createApp({ repository, ...options });
  const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory, { recursive: true, force: true }); });
  const request = async (endpoint, body, method = 'POST', headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${endpoint}`, { method: body === undefined ? 'GET' : method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  return { request, repository };
}
test('API ignores forged identities and denies foreign cards, groups and owner actions', async t => {
  const { request, repository } = await setup(t);
  let response = await request('/contributions', { groupId: 'japan-2027', amount: '12.34', memberId: 'andrew', userId: 'andrew' });
  assert.equal(response.status, 201);
  assert.equal(repository.read().contributions[0].userId, 'helen');
  assert.equal(repository.read().contributions[0].amountCents, 1234);
  response = await request('/card-payments', { cardId: 'japan-andrew', merchant: 'Cafe', amount: '10', category: 'Meals' });
  assert.equal(response.status, 404);
  assert.equal((await request('/cards/japan-andrew', { status: 'inactive' }, 'PATCH')).status, 404);
  assert.equal((await request('/groups/home-together/rules', DEFAULT_RULES, 'PATCH')).status, 403);
  const foreign = await repository.change(state => createGroup(state, 'andrew', { name: 'Private group', memberIds: ['aurora'] }));
  assert.equal((await request('/contributions', { groupId: foreign.id, amount: '1' })).status, 404);
  const app = (await request('/app')).data;
  assert.equal(app.groups.some(item => item.id === foreign.id), false);
  assert.deepEqual(app.cards.map(card => card.userId), ['helen', 'helen']);
  assert.equal((await request('/contributions', { groupId: 'japan-2027', amount: '1' }, 'POST', { Origin: 'https://unrelated.example' })).status, 403);
});
test('group creation and card controls persist through API responses', async t => {
  const { request } = await setup(t);
  const created = await request('/groups', { name: 'New trip', memberIds: ['andrew'], ownerId: 'andrew' });
  assert.equal(created.status, 201);
  assert.equal(created.data.result.ownerId, 'helen');
  const card = created.data.app.cards.find(item => item.groupId === created.data.result.id);
  assert.equal((await request(`/cards/${card.id}`, { makeDefault: true }, 'PATCH')).data.app.user.defaultCardId, card.id);
  const inactive = await request(`/cards/${card.id}`, { status: 'inactive' }, 'PATCH');
  assert.notEqual(inactive.data.app.user.defaultCardId, card.id);
  const declined = await request('/card-payments', { cardId: card.id, merchant: 'Cafe', amount: '1', category: 'Meals' });
  assert.match(declined.data.result.reason, /inactive/);
  assert.equal((await request('/app')).data.cards.find(item => item.id === card.id).status, 'inactive');
});
test('test Checkout credits only a matching signed paid event, exactly once and to the actor', async t => {
  let checkoutInput;
  const secret = 'whsec_jointly_fixture_only';
  const stripeClient = { webhooks: Stripe.webhooks, checkout: { sessions: { create: async input => { checkoutInput = input; return { id: 'cs_fixture', url: 'https://checkout.stripe.com/fixture', livemode: false }; } } } };
  const { request, repository } = await setup(t, { stripeClient, webhookSecret: secret });
  const before = repository.read().contributions.length;
  assert.equal((await request('/stripe/contribution-checkout', { groupId: 'home-together', amount: '25', memberId: 'andrew', returnTo: 'mobile' })).status, 201);
  assert.equal(checkoutInput.metadata.member_id, 'helen');
  assert.equal(checkoutInput.metadata.group_id, 'home-together');
  assert.equal(checkoutInput.line_items[0].price_data.unit_amount, 2500);
  assert.equal(checkoutInput.success_url, 'jointly://checkout-result?checkout=success&group=home-together');
  assert.equal(checkoutInput.cancel_url, 'jointly://checkout-result?checkout=cancel&group=home-together');
  assert.equal(repository.read().contributions.length, before);
  const event = { id: 'evt_fixture', type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_fixture', livemode: false, payment_status: 'paid', currency: 'usd', amount_total: 2500, metadata: checkoutInput.metadata } } };
  async function deliver(value, signature) {
    const payload = JSON.stringify(value);
    return request('/stripe/webhook', payload, 'POST', { 'stripe-signature': signature || Stripe.webhooks.generateTestHeaderString({ payload, secret }) });
  }
  assert.equal((await deliver(event, 'bad')).status, 400);
  assert.equal((await deliver({ ...event, livemode: true })).status, 400);
  const copy = () => structuredClone(event);
  const unpaid = copy(); unpaid.data.object.payment_status = 'unpaid';
  assert.equal((await deliver(unpaid)).status, 200);
  const mismatch = copy(); mismatch.data.object.amount_total = 9999;
  assert.equal((await deliver(mismatch)).status, 400);
  const otherCurrency = copy(); otherCurrency.data.object.currency = 'eur';
  assert.equal((await deliver(otherCurrency)).status, 400);
  const unknown = copy(); unknown.data.object.id = 'cs_unrelated';
  assert.equal((await deliver(unknown)).status, 200);
  assert.equal(repository.read().contributions.length, before);
  assert.equal((await deliver(event)).status, 200);
  assert.equal((await deliver(event)).status, 200);
  const after = repository.read();
  assert.equal(after.contributions.length, before + 1);
  assert.equal(after.contributions[0].userId, 'helen');
  assert.equal(after.contributions[0].groupId, 'home-together');
  assert.equal(after.contributions[0].amountCents, 2500);
});
test('live keys do not enable Checkout', async t => {
  const { request } = await setup(t, { secretKey: 'sk_live_fixture', webhookSecret: 'whsec_fixture' });
  assert.equal((await request('/config')).data.checkoutReady, false);
  assert.equal((await request('/stripe/contribution-checkout', { groupId: 'japan-2027', amount: '10' })).status, 409);
});
test('card colours and wrong-card moves use the server identity and never leak card details', async t => {
  const { request, repository } = await setup(t);
  assert.equal((await request('/groups/home-together', { color: 'coral' }, 'PATCH')).status, 403);
  assert.equal((await request('/groups/japan-2027', { color: 'neon' }, 'PATCH')).status, 422);
  let response = await request('/groups/japan-2027', { color: 'teal', userId: 'andrew' }, 'PATCH');
  assert.equal(response.status, 200);
  assert.equal(response.data.app.cards.find(card => card.groupId === 'japan-2027').color, 'teal');
  assert.deepEqual((await request('/groups/suggested-color?memberIds=aurora')).data, { color: 'lilac' }); // Japan is teal now.
  assert.equal((await request('/groups/suggested-color?memberIds=nobody')).status, 422);
  // Helen cannot move Andrew's payment, even by claiming to be him.
  assert.equal((await request('/card-payments/grocery-run/correction', { toGroupId: 'japan-2027', userId: 'andrew', requestedBy: 'andrew' })).status, 403);
  response = await request('/card-payments/grocery-run/correction/decision', { decision: 'approve' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.result, { status: 'approved' });
  assert.equal(JSON.stringify(response.data).includes('japan-andrew'), false);
  const moved = response.data.app.payments.find(item => item.id === 'grocery-run');
  assert.deepEqual([moved.groupId, moved.movedFrom.groupName], ['home-together', 'Japan 2027']);
  assert.equal(repository.read().payments.find(item => item.id === 'grocery-run').cardId, 'japan-andrew');
  assert.equal((await request('/card-payments/grocery-run/correction/decision', { decision: 'approve' })).status, 409);
  response = await request('/card-payments/sushi/correction', { toGroupId: 'home-together' });
  assert.equal(response.status, 201);
  assert.equal(repository.read().payments.find(item => item.id === 'sushi').correction.requestedBy, 'helen');
});
