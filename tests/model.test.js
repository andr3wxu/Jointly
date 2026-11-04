import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createSeed } from '../shared/seed.js';
import { snapshot, createGroup, updateCard, updateRules, simulatePayment, decidePayment, addContribution, amountToCents, DEFAULT_RULES } from '../shared/model.js';
import { openStore, migrateLegacy } from '../server/store.js';

const today = '2026-11-04T03:00:00Z';
const fresh = () => { const state = createSeed(today); state.payments = []; return state; };
const pay = (state, amount = '10', overrides = {}, actor = 'helen', now = today) => simulatePayment(state, actor, { cardId: `japan-${actor}`, merchant: 'Test merchant', category: 'Meals', amount, ...overrides }, now);
const limits = (state, rules) => updateRules(state, 'helen', 'japan-2027', { ...DEFAULT_RULES, approvalThresholdCents: null, ...rules });
const group = (state, id = 'japan-2027') => snapshot(state, 'helen', today).groups.find(item => item.id === id);

test('only personal cards appear, including across groups; shared history omits other card details', () => {
  const state = createSeed(today);
  const app = snapshot(state);
  assert.deepEqual(app.cards.map(card => card.id), ['japan-helen', 'home-helen']);
  for (const payment of app.payments.filter(item => item.userId !== 'helen')) {
    assert.equal(payment.cardId, undefined); assert.equal(payment.last4, undefined);
  }
  for (const other of state.cards.filter(card => card.userId !== 'helen')) assert.equal(JSON.stringify(app).includes(other.id), false);
  assert.throws(() => pay(state, '5', { cardId: 'japan-andrew' }), { status: 404 });
  assert.throws(() => updateCard(state, 'helen', 'japan-andrew', { status: 'inactive' }), { status: 404 });
});
test('new groups have independent wallets and one private card per member', () => {
  const state = fresh();
  const original = group(state).balanceCents;
  const newGroup = createGroup(state, 'helen', { name: 'Weekend', memberIds: ['andrew'] }, today);
  assert.equal(state.cards.filter(item => item.groupId === newGroup.id).length, 2);
  const card = snapshot(state).cards.find(item => item.groupId === newGroup.id);
  assert.equal(pay(state, '10', { cardId: card.id }).status, 'declined');
  addContribution(state, 'helen', newGroup.id, 2000);
  assert.equal(pay(state, '10', { cardId: card.id }).status, 'captured');
  assert.equal(group(state, newGroup.id).balanceCents, 1000);
  assert.equal(group(state).balanceCents, original);
  assert.equal(snapshot(state, 'aurora').groups.some(item => item.id === newGroup.id), false);
  assert.throws(() => addContribution(state, 'aurora', newGroup.id, 100), { status: 404 });
});
test('default card follows activation, deactivation and payment without an explicit card', () => {
  const state = fresh();
  updateCard(state, 'helen', 'home-helen', { makeDefault: true });
  const payment = pay(state, '5', { cardId: undefined, category: 'Groceries' });
  assert.equal(payment.groupId, 'home-together');
  updateCard(state, 'helen', 'home-helen', { status: 'inactive' });
  assert.equal(snapshot(state).user.defaultCardId, 'japan-helen');
  assert.throws(() => updateCard(state, 'helen', 'home-helen', { makeDefault: true }), { status: 422 });
  updateCard(state, 'helen', 'japan-helen', { status: 'inactive' });
  assert.equal(snapshot(state).user.defaultCardId, null);
  assert.equal(pay(state).reason, 'This card is inactive.');
  updateCard(state, 'helen', 'home-helen', { status: 'active' });
  assert.equal(snapshot(state).user.defaultCardId, 'home-helen');
  assert.equal(state.users.find(user => user.id === 'andrew').defaultCardId, 'japan-andrew');
});
test('limits reject a large payment, blocked categories, and cumulative daily spending', () => {
  const state = fresh();
  limits(state, { transactionLimitCents: 3000, dailyMemberLimitCents: 4000, dailyWalletLimitCents: 6000, allowedCategories: ['Meals'] });
  assert.match(pay(state, '31').reason, /per-payment/);
  assert.match(pay(state, '2', { category: 'Other' }).reason, /not allowed/);
  assert.equal(pay(state, '30').status, 'captured');
  assert.match(pay(state, '11').reason, /your daily/);
  assert.equal(pay(state, '30', {}, 'andrew').status, 'captured');
  assert.match(pay(state, '1', {}, 'aurora').reason, /wallet’s daily/);
  assert.equal(group(state).spentCents, 6000);
});
test('daily limits reset at the group timezone midnight, not UTC midnight', () => {
  const state = fresh();
  limits(state, { dailyMemberLimitCents: 1000 });
  assert.equal(pay(state, '10', {}, 'helen', '2026-11-04T15:59:00Z').status, 'captured');
  assert.equal(pay(state, '1', {}, 'helen', '2026-11-04T15:59:30Z').status, 'declined');
  assert.equal(pay(state, '10', {}, 'helen', '2026-11-04T16:00:00Z').status, 'captured');
});
test('only owners edit group rules or approve payments, and approval cannot bypass changed rules', () => {
  const state = fresh();
  assert.throws(() => updateRules(state, 'andrew', 'japan-2027', DEFAULT_RULES), { status: 403 });
  assert.throws(() => updateRules(state, 'helen', 'home-together', DEFAULT_RULES), { status: 403 });
  const pending = pay(state, '300', {}, 'andrew');
  assert.equal(pending.status, 'requires_approval');
  assert.equal(group(state).spentCents, 0);
  assert.throws(() => decidePayment(state, 'andrew', pending.id, 'approve', today), { status: 403 });
  limits(state, { transactionLimitCents: 20000 });
  assert.match(decidePayment(state, 'helen', pending.id, 'approve', today).reason, /per-payment/);
  assert.equal(group(state).spentCents, 0);
  assert.throws(() => decidePayment(state, 'helen', pending.id, 'approve', today), { status: 409 });
});
test('pending approvals recheck available wallet funds and card activation', () => {
  const state = fresh();
  state.contributions = state.contributions.filter(item => item.groupId !== 'japan-2027');
  addContribution(state, 'helen', 'japan-2027', 40000);
  const a = pay(state, '300');
  const b = pay(state, '300', {}, 'andrew');
  assert.equal(decidePayment(state, 'helen', a.id, 'approve', today).status, 'captured');
  assert.match(decidePayment(state, 'helen', b.id, 'approve', today).reason, /not enough/);
  addContribution(state, 'helen', 'japan-2027', 40000);
  const c = pay(state, '300');
  updateCard(state, 'helen', 'japan-helen', { status: 'inactive' });
  assert.match(decidePayment(state, 'helen', c.id, 'approve', today).reason, /inactive/);
  assert.equal(group(state).spentCents, 30000);
});
test('invalid currency amounts and rules never enter the ledger', () => {
  for (const value of ['-1', '0', '0.001', '1e2', 'Infinity', '', null, true]) assert.throws(() => amountToCents(value));
  assert.equal(amountToCents('0.29'), 29);
  assert.throws(() => limits(fresh(), { dailyMemberLimitCents: 12.5 }));
  assert.throws(() => limits(fresh(), { allowedCategories: ['Unrecognized'] }));
});
test('legacy migration preserves balances and uncertain spenders, backs up data, and survives restart', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'jointly-migration-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'ledger.json');
  const legacy = { group: { id: 'japan', name: 'Japan', approvalAmount: 250 }, members: [{ id: 'helen', name: 'Helen Yin', role: 'Owner', contributed: 100 }, { id: 'andrew', name: 'Andrew Xu', contributed: 50 }], expenses: [{ id: 'dinner', merchant: 'Dinner', amount: 12.34, category: 'Meals', createdAt: 'Today' }], processedStripeSessions: ['cs_existing'] };
  await writeFile(file, JSON.stringify(legacy));
  const repo = await openStore(file);
  assert.deepEqual(JSON.parse(await readFile(`${file}.pre-groups.backup`)), legacy);
  assert.equal(snapshot(repo.read()).groups[0].balanceCents, 13766);
  assert.equal(repo.read().payments[0].userId, null);
  assert.deepEqual(repo.read().processedStripeSessions, ['cs_existing']);
  await repo.change(state => createGroup(state, 'helen', { name: 'Another group' }));
  const restarted = await openStore(file);
  assert.equal(restarted.read().groups.length, 2);
  assert.deepEqual(JSON.parse(await readFile(`${file}.pre-groups.backup`)), legacy);
  assert.equal(migrateLegacy(restarted.read()).schemaVersion, 2);
});
test('serialized writes prevent concurrent overspending, roll back failures and refuse corrupt data', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'jointly-store-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'ledger.json');
  const repo = await openStore(file);
  const newGroup = await repo.change(state => createGroup(state, 'helen', { name: 'Tiny wallet' }));
  const card = snapshot(repo.read()).cards.find(item => item.groupId === newGroup.id);
  await repo.change(state => addContribution(state, 'helen', newGroup.id, 100));
  const payments = await Promise.all([1, 2].map(() => repo.change(state => pay(state, '1', { cardId: card.id }))));
  assert.deepEqual(payments.map(item => item.status), ['captured', 'declined']);
  await assert.rejects(repo.change(state => { state.groups = []; throw new Error('stop'); }));
  assert.equal(repo.read().groups.length, 3);
  await writeFile(file, 'broken json');
  await assert.rejects(openStore(file));
  assert.equal(await readFile(file, 'utf8'), 'broken json');
});
