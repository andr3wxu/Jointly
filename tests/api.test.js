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
  assert.deepEqual(app.cards.map(card => card.userId), ['helen', 'helen', 'helen']);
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
test('manual expense routes take the payer from the server and guard deletes', async t => {
  const { request, repository } = await setup(t);
  const balance = async () => (await request('/app')).data.groups.find(item => item.id === 'japan-2027').balanceCents;
  const before = await balance();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(new Date());
  let response = await request('/groups/japan-2027/manual-expenses', { merchant: 'Cash ramen', amount: '18.50', category: 'Meals', date: today, paidByUserId: 'andrew', userId: 'andrew', memberId: 'andrew' });
  assert.equal(response.status, 201);
  assert.deepEqual(Object.keys(response.data.result).sort(), ['amountCents', 'id', 'merchant', 'status']);
  const id = response.data.result.id;
  const stored = repository.read().payments.find(item => item.id === id);
  assert.deepEqual([stored.userId, stored.paidByUserId, stored.source, stored.cardId], ['helen', 'helen', 'manual', null]);
  assert.equal(await balance(), before);
  assert.equal((await request('/groups/home-together/manual-expenses', { merchant: 'Takeaway', amount: '5', category: 'Meals', date: today })).status, 422);
  const foreign = await repository.change(state => createGroup(state, 'andrew', { name: 'Private group', memberIds: ['aurora'] }));
  assert.equal((await request(`/groups/${foreign.id}/manual-expenses`, { merchant: 'Cafe', amount: '5', category: 'Meals', date: today })).status, 404);
  // Aurora's seeded cash taxi: Helen owns Japan 2027, so she may delete it; Jessica's group is another matter.
  assert.equal((await request('/manual-expenses/cash-taxi', {}, 'DELETE', { Origin: 'https://unrelated.example' })).status, 403);
  assert.ok(repository.read().payments.some(item => item.id === 'cash-taxi'));
  assert.equal((await request('/manual-expenses/hardware-store', {}, 'DELETE')).status, 403); // Andrew's, in Jessica's group
  assert.equal((await request('/manual-expenses/sushi', {}, 'DELETE')).status, 409);
  assert.equal((await request('/manual-expenses/nope', {}, 'DELETE')).status, 404);
  response = await request(`/manual-expenses/${id}`, {}, 'DELETE');
  assert.equal(response.status, 200);
  assert.equal(response.data.app.payments.some(item => item.id === id), false);
  assert.equal((await request('/manual-expenses/cash-taxi', {}, 'DELETE')).status, 200);
});
test('settle-up routes act as the server identity; members close out their own balance, parties record transfers', async t => {
  const { request, repository } = await setup(t);
  const home = async () => (await request('/app')).data.groups.find(item => item.id === 'home-together');
  let plan = (await home()).settlement;
  assert.deepEqual(plan.transfers.map(line => [line.fromUserId, line.toUserId, line.amountCents]), [['helen', 'andrew', 4078], ['helen', 'jessica', 2077]]);
  // Helen can't close out Jessica's balance, even by claiming to be Jessica.
  assert.equal((await request('/groups/home-together/settlements', { fromUserId: null, toUserId: 'jessica', amountCents: 4590, userId: 'jessica', recordedBy: 'jessica' })).status, 403);
  assert.equal((await request('/groups/home-together/settlements', { fromUserId: 'helen', toUserId: 'andrew', amountCents: 4000 })).status, 409);
  assert.equal((await request('/groups/home-together/settlements', { fromUserId: 'helen', toUserId: 'andrew', amountCents: 4078 }, 'POST', { Origin: 'https://unrelated.example' })).status, 403);
  const foreign = await repository.change(state => createGroup(state, 'andrew', { name: 'Private group', memberIds: ['aurora'] }));
  assert.equal((await request(`/groups/${foreign.id}/settlements`, { fromUserId: 'aurora', toUserId: 'andrew', amountCents: 1 })).status, 404);
  const response = await request('/groups/home-together/settlements', { fromUserId: 'helen', toUserId: 'andrew', amountCents: 4078, recordedBy: 'andrew' });
  assert.equal(response.status, 201);
  assert.deepEqual([response.data.result.kind, response.data.result.recordedBy], ['transfer', 'helen']);
  plan = response.data.app.groups.find(item => item.id === 'home-together').settlement;
  assert.deepEqual(plan.transfers.map(line => [line.fromUserId, line.toUserId, line.amountCents]), [['helen', 'jessica', 2077]]);
});
test('a signed Stripe test contribution of a negative balance tops you up to zero, with no webhook changes', async t => {
  const secret = 'whsec_jointly_fixture_only';
  let checkoutInput;
  const stripeClient = { webhooks: Stripe.webhooks, checkout: { sessions: { create: async input => { checkoutInput = input; return { id: 'cs_settle', url: 'https://checkout.stripe.com/fixture', livemode: false }; } } } };
  const { request } = await setup(t, { stripeClient, webhookSecret: secret });
  const helen = async () => (await request('/app')).data.groups.find(item => item.id === 'home-together').settlement.members.find(member => member.userId === 'helen');
  assert.equal((await helen()).outstandingCents, -6155);
  assert.equal((await request('/stripe/contribution-checkout', { groupId: 'home-together', amount: '61.55' })).status, 201);
  const payload = JSON.stringify({ id: 'evt_settle', type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_settle', livemode: false, payment_status: 'paid', currency: 'usd', amount_total: 6155, metadata: checkoutInput.metadata } } });
  assert.equal((await request('/stripe/webhook', payload, 'POST', { 'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload, secret }) })).status, 200);
  assert.equal((await helen()).outstandingCents, 0);
  const plan = (await request('/app')).data.groups.find(item => item.id === 'home-together').settlement;
  // Jessica and Andrew can now close out their whole balances from the wallet.
  assert.deepEqual([plan.transfers, plan.payouts.map(line => [line.toUserId, line.amountCents])], [[], [['jessica', 6667], ['andrew', 5488]]]);
});
