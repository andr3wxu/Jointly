import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createSeed } from '../shared/seed.js';
import { snapshot, createGroup, updateGroup, updateCard, updateRules, simulatePayment, decidePayment, addContribution, amountToCents, suggestColor, requestCorrection, decideCorrection, addManualExpense, deleteManualExpense, parseSplit, settlement, recordSettlement, COLOR_IDS, DEFAULT_RULES } from '../shared/model.js';
import { openStore, migrate } from '../server/store.js';

const today = '2026-11-04T03:00:00Z';
const fresh = () => { const state = createSeed(today); state.payments = []; return state; };
const pay = (state, amount = '10', overrides = {}, actor = 'helen', now = today) => simulatePayment(state, actor, { cardId: `japan-${actor}`, merchant: 'Test merchant', category: 'Meals', amount, ...overrides }, now);
const limits = (state, rules) => updateRules(state, 'helen', 'japan-2027', { ...DEFAULT_RULES, approvalThresholdCents: null, ...rules });
const group = (state, id = 'japan-2027') => snapshot(state, 'helen', today).groups.find(item => item.id === id);

test('only personal cards appear, including across groups; shared history omits other card details', () => {
  const state = createSeed(today);
  const app = snapshot(state);
  assert.deepEqual(app.cards.map(card => card.id), ['japan-helen', 'home-helen', 'friday-helen']);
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
  updateCard(state, 'helen', 'friday-helen', { status: 'inactive' }); // Leave Helen two cards to switch between.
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
  assert.equal(migrate(restarted.read()).schemaVersion, 3);
  assert.equal(restarted.read().groups[0].color, 'lilac');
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
  assert.equal(repo.read().groups.length, 4);
  await writeFile(file, 'broken json');
  await assert.rejects(openStore(file));
  assert.equal(await readFile(file, 'utf8'), 'broken json');
});

test('card colours: suggestion avoids colours the members already see, owner can change it', () => {
  const state = fresh();
  assert.deepEqual(snapshot(state).groups.map(item => item.color), ['lilac', 'sage', 'amber']);
  assert.equal(suggestColor(state, ['helen']), 'ocean');
  assert.equal(suggestColor(state, ['aurora']), 'sage'); // Aurora only sees Japan's lilac card.
  const solo = createGroup(state, 'aurora', { name: 'Aurora solo' }, today);
  assert.equal(solo.color, 'sage');
  assert.equal(createGroup(state, 'helen', { name: 'Chosen', color: 'coral' }, today).color, 'coral');
  assert.equal(createGroup(state, 'helen', { name: 'Fallback', color: 'neon' }, today).color, 'ocean');
  for (let index = 0; index < COLOR_IDS.length; index++) createGroup(state, 'jessica', { name: `Many ${index}` }, today);
  assert.ok(COLOR_IDS.includes(suggestColor(state, ['jessica'])));
  assert.equal(snapshot(state).cards.find(card => card.groupId === 'japan-2027').color, 'lilac');
  updateGroup(state, 'helen', 'japan-2027', { color: 'teal' });
  assert.equal(group(state).color, 'teal');
  assert.throws(() => updateGroup(state, 'helen', 'japan-2027', { color: 'neon' }), { status: 422 });
  assert.throws(() => updateGroup(state, 'helen', 'home-together', { color: 'amber' }), { status: 403 });
  assert.throws(() => updateGroup(state, 'helen', solo.id, { color: 'amber' }), { status: 404 });
});
test('wrong-card moves: spender requests, original owner decides, money moves once', () => {
  const state = fresh();
  const payment = pay(state, '30', { category: 'Groceries' }, 'andrew');
  const japanBefore = group(state).balanceCents;
  const homeBefore = group(state, 'home-together').balanceCents;
  assert.throws(() => requestCorrection(state, 'helen', payment.id, { toGroupId: 'home-together' }), { status: 403 });
  assert.throws(() => requestCorrection(state, 'andrew', payment.id, { toGroupId: 'japan-2027' }), { status: 422 });
  assert.throws(() => requestCorrection(state, 'aurora', payment.id, { toGroupId: 'home-together' }), { status: 403 });
  assert.throws(() => requestCorrection(state, 'andrew', 'missing', { toGroupId: 'home-together' }), { status: 404 });
  requestCorrection(state, 'andrew', payment.id, { toGroupId: 'home-together' }, today);
  assert.throws(() => requestCorrection(state, 'andrew', payment.id, { toGroupId: 'home-together' }), { status: 409 });
  assert.equal(group(state).pendingCount, 1);
  assert.throws(() => decideCorrection(state, 'andrew', payment.id, 'approve'), { status: 403 });
  assert.throws(() => decideCorrection(state, 'jessica', payment.id, 'approve'), { status: 403 }); // Target owner can't decide.
  // Other members see the request without Andrew's card details.
  const shared = snapshot(state, 'helen', today).payments.find(item => item.id === payment.id);
  assert.equal(shared.correction.toGroupName, 'Home together');
  assert.equal(shared.cardId, undefined); assert.equal(JSON.stringify(shared).includes('japan-andrew'), false);
  assert.equal(decideCorrection(state, 'helen', payment.id, 'approve', today).status, 'approved');
  assert.equal(group(state).balanceCents, japanBefore + 3000);
  assert.equal(group(state, 'home-together').balanceCents, homeBefore - 3000);
  const moved = snapshot(state, 'helen', today).payments.find(item => item.id === payment.id);
  assert.deepEqual([moved.groupId, moved.movedFrom.groupName, moved.movedFrom.approvedByName], ['home-together', 'Japan 2027', 'Helen Yin']);
  // Japan-only members still see where it went; the payment can't move again.
  assert.equal(snapshot(state, 'aurora', today).payments.find(item => item.id === payment.id).movedFrom.groupId, 'japan-2027');
  assert.equal(snapshot(state, 'andrew', today).payments.find(item => item.id === payment.id).canFlag, false);
  assert.throws(() => requestCorrection(state, 'andrew', payment.id, { toGroupId: 'japan-2027' }), { message: /already been moved/ });
  assert.throws(() => decideCorrection(state, 'jessica', payment.id, 'approve'), { status: 409 });
});
test('wrong-card moves are declined when the target wallet or rules cannot take them', () => {
  const state = fresh();
  limits(state, {});
  const meal = pay(state, '30', {}, 'helen');
  requestCorrection(state, 'helen', meal.id, { toGroupId: 'home-together' }, today);
  assert.deepEqual(decideCorrection(state, 'helen', meal.id, 'approve', today), { ...meal.correction, status: 'declined', reason: 'Meals isn’t allowed in Home together.' });
  assert.equal(state.payments.find(item => item.id === meal.id).groupId, 'japan-2027');
  const big = pay(state, '700', { category: 'Groceries' }, 'helen');
  requestCorrection(state, 'helen', big.id, { toGroupId: 'home-together' }, today); // Re-requesting after a decline is allowed.
  assert.equal(decideCorrection(state, 'helen', big.id, 'approve', today).reason, 'Home together’s wallet can’t cover this payment.');
  requestCorrection(state, 'helen', big.id, { toGroupId: 'home-together' }, today);
  assert.equal(decideCorrection(state, 'helen', big.id, 'decline', today).reason, 'Declined by the group owner.');
  const declined = pay(state, '2000', {}, 'helen');
  assert.equal(declined.status, 'declined');
  assert.throws(() => requestCorrection(state, 'helen', declined.id, { toGroupId: 'home-together' }), { status: 409 });
});
test('v2 ledgers migrate to v3 with a backup, distinct colours and unchanged money', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'jointly-v3-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'ledger.json');
  const v2 = createSeed(today);
  v2.schemaVersion = 2; delete v2.settlements;
  for (const item of v2.groups) delete item.color;
  v2.groups.push({ ...v2.groups[0], id: 'japan-2028', name: 'Japan 2028', memberIds: ['helen', 'andrew'] });
  await writeFile(file, JSON.stringify(v2));
  const before = snapshot(v2, 'helen', today);
  const repo = await openStore(file);
  assert.deepEqual(JSON.parse(await readFile(`${file}.pre-v3.backup`)), v2);
  const after = snapshot(repo.read(), 'helen', today);
  assert.equal(repo.read().schemaVersion, 3);
  assert.deepEqual(repo.read().settlements, []);
  assert.deepEqual(after.groups.map(item => item.color), ['lilac', 'sage', 'ocean', 'coral']);
  assert.deepEqual(after.groups.map(item => item.balanceCents), before.groups.map(item => item.balanceCents));
  assert.deepEqual(repo.read().cards, v2.cards);
  assert.deepEqual(repo.read().payments, v2.payments);
  const restarted = await openStore(file);
  assert.deepEqual(restarted.read(), repo.read());
});

const expense = (state, overrides = {}, actor = 'helen', groupId = 'japan-2027', now = today) => addManualExpense(state, actor, groupId, { merchant: 'Cash taxi', amount: '40', category: 'Transit', date: '2026-11-03', ...overrides }, now);
test('manual expenses are recorded without touching the wallet or card allowances', () => {
  const state = fresh();
  limits(state, { dailyMemberLimitCents: 5000, dailyWalletLimitCents: 5000 });
  const before = group(state).balanceCents;
  const allowance = snapshot(state, 'helen', today).cards.find(card => card.id === 'japan-helen').availableTodayCents;
  const payment = expense(state, { amount: '45', date: '2026-11-04', note: '  Paid in cash  ' });
  assert.equal(payment.status, 'captured');
  assert.deepEqual([payment.source, payment.cardId, payment.paidByUserId, payment.spentOn, payment.note], ['manual', null, 'helen', '2026-11-04', 'Paid in cash']);
  assert.equal(group(state).balanceCents, before);
  assert.equal(group(state).spentCents, 0);
  assert.equal(group(state).manualCents, 4500);
  assert.equal(snapshot(state, 'helen', today).cards.find(card => card.id === 'japan-helen').availableTodayCents, allowance);
  // Card limits still see an untouched day.
  assert.equal(pay(state, '50').status, 'captured');
});
test('manual expenses validate category, date, note and split, and ignore a forged payer', () => {
  const state = fresh();
  assert.throws(() => expense(state, { category: 'Meals' }, 'helen', 'home-together'), { status: 422, message: 'Meals isn’t allowed in this group.' });
  for (const date of ['2026-11-05', '2026-02-30', '11/03/2026', '2025-11-03', undefined]) assert.throws(() => expense(state, { date }), { status: 422 }, String(date));
  assert.equal(expense(state, { date: '2025-11-04' }).spentOn, '2025-11-04'); // exactly a year ago
  // Today in Hong Kong is already the 5th at 16:00 UTC on the 4th.
  assert.equal(expense(state, { date: '2026-11-05' }, 'helen', 'japan-2027', '2026-11-04T16:00:00Z').spentOn, '2026-11-05');
  assert.throws(() => expense(state, { note: 'x'.repeat(201) }), { status: 422 });
  assert.throws(() => expense(state, { splitWith: [] }), { status: 422 });
  assert.throws(() => expense(state, { splitWith: ['helen', 'stranger'] }), { status: 422 });
  assert.throws(() => expense(state, {}, 'aurora', 'home-together'), { status: 404 });
  const split = expense(state, { splitWith: ['andrew', 'helen', 'helen'], paidByUserId: 'andrew', userId: 'andrew' });
  assert.deepEqual(split.splitWith, ['helen', 'andrew']);
  assert.equal(split.paidByUserId, 'helen');
  assert.equal(expense(state, { splitWith: state.groups[0].memberIds }).splitWith, undefined);
  assert.equal(parseSplit(state.groups[0], undefined), undefined);
});
test('manual expenses at the threshold need approval, which only rechecks the category', () => {
  const state = fresh();
  state.contributions = [];
  const pending = expense(state, { amount: '250' }, 'andrew');
  assert.equal(pending.status, 'requires_approval');
  assert.equal(group(state).pendingCount, 1);
  assert.equal(group(state).manualCents, 0);
  // An empty wallet and tight card limits don't block a manual expense.
  limits(state, { transactionLimitCents: 100, approvalThresholdCents: 1000 });
  const approved = decidePayment(state, 'helen', pending.id, 'approve', today);
  assert.equal(approved.status, 'captured');
  assert.equal(approved.capturedAt, '2026-11-03T12:00:00.000Z');
  assert.equal(group(state).manualCents, 25000);
  const blocked = expense(state, { amount: '20' }, 'andrew');
  limits(state, { approvalThresholdCents: 1000, allowedCategories: ['Meals'] });
  assert.equal(decidePayment(state, 'helen', blocked.id, 'approve', today).reason, 'Transit isn’t allowed in this group.');
});
test('manual expense delete windows: payer while pending or within 24 hours, owner any time', () => {
  const state = fresh();
  const later = '2026-11-05T03:00:01Z';
  const own = expense(state, {}, 'andrew');
  assert.equal(snapshot(state, 'andrew', today).payments.find(item => item.id === own.id).canDelete, true);
  assert.equal(snapshot(state, 'andrew', later).payments.find(item => item.id === own.id).canDelete, false);
  assert.equal(snapshot(state, 'aurora', today).payments.find(item => item.id === own.id).canDelete, false);
  assert.throws(() => deleteManualExpense(state, 'aurora', own.id, today), { status: 403 });
  assert.throws(() => deleteManualExpense(state, 'andrew', own.id, later), { status: 403, message: 'You can delete your own expense within 24 hours.' });
  const pending = expense(state, { amount: '300' }, 'andrew');
  deleteManualExpense(state, 'andrew', pending.id, later);
  assert.equal(state.payments.some(item => item.id === pending.id), false);
  deleteManualExpense(state, 'helen', own.id, later); // Helen owns Japan 2027
  assert.equal(state.payments.length, 0);
  const card = pay(state);
  assert.throws(() => deleteManualExpense(state, 'helen', card.id, today), { status: 409 });
  const home = expense(state, { category: 'Groceries' }, 'helen', 'home-together');
  assert.throws(() => deleteManualExpense(state, 'aurora', home.id, today), { status: 404 });
});
test('manual expenses cannot be moved and never expose a card', () => {
  const state = createSeed(today);
  const taxi = snapshot(state, 'helen', today).payments.find(item => item.id === 'cash-taxi');
  assert.deepEqual([taxi.source, taxi.paidByName, taxi.canFlag, taxi.cardId, taxi.last4], ['manual', 'Aurora Shi', false, undefined, undefined]);
  assert.throws(() => requestCorrection(state, 'aurora', 'cash-taxi', { toGroupId: 'home-together' }), { status: 409 });
  assert.equal(snapshot(state, 'helen', today).payments.find(item => item.id === 'hardware-store').splitWith.join(), 'helen,andrew');
});

// Settle-up: after every payout and transfer line is applied, each member's residual must be exactly zero.
function assertSettles(plan, label = '') {
  const residual = Object.fromEntries(plan.members.map(member => [member.userId, member.outstandingCents]));
  for (const line of plan.payouts) residual[line.toUserId] -= line.amountCents;
  for (const line of plan.transfers) { residual[line.fromUserId] += line.amountCents; residual[line.toUserId] -= line.amountCents; }
  assert.deepEqual(Object.values(residual).filter(value => value !== 0), [], `${label} residuals ${JSON.stringify(residual)}`);
  assert.equal(plan.members.reduce((total, member) => total + member.outstandingCents, 0), plan.walletCents, `${label} outstanding sums to wallet`);
  for (const member of plan.members) assert.equal(member.contributedCents - member.spentCents + member.manualCents - member.paidBackCents + member.directCents, member.outstandingCents, `${label} ${member.userId}'s balance parts add up`);
  assert.equal(plan.payouts.reduce((total, line) => total + line.amountCents, 0), Math.max(0, plan.walletCents), `${label} payouts empty the wallet`);
  assert.ok(plan.transfers.length <= Math.max(0, plan.members.length - 1), `${label} at most n−1 transfers`);
  for (const line of [...plan.payouts, ...plan.transfers]) assert.ok(Number.isSafeInteger(line.amountCents) && line.amountCents > 0, `${label} positive whole cents`);
  // Closing out never refunds more than the person's balance.
  for (const line of plan.payouts) assert.ok(line.amountCents <= plan.members.find(member => member.userId === line.toUserId).outstandingCents, `${label} close-out within balance`);
}
// A small group with no history: Helen (owner), Andrew and Aurora.
function trio(contributions = {}) {
  const state = createSeed(today);
  Object.assign(state, { payments: [], settlements: [], contributions: [] });
  const created = createGroup(state, 'helen', { name: 'Trio', memberIds: ['andrew', 'aurora'] }, today);
  for (const [userId, cents] of Object.entries(contributions)) addContribution(state, userId, created.id, cents, { now: today });
  return { state, groupId: created.id };
}
const spend = (state, groupId, userId, amountCents, extra = {}) => state.payments.unshift({ id: crypto.randomUUID(), userId, cardId: null, groupId, merchant: 'Spend', amountCents, category: 'Other', status: 'captured', createdAt: today, capturedAt: today, ...extra });
const lineMap = lines => Object.fromEntries(lines.map(line => [`${line.fromUserId}>${line.toUserId}`, line.amountCents]));

test('settle-up: uneven contributions are paid back from the wallet, the rest between members', () => {
  const { state, groupId } = trio({ helen: 9000, andrew: 3000 });
  spend(state, groupId, 'helen', 9000);
  const plan = settlement(state, groupId, today);
  assert.deepEqual(plan.members.map(member => [member.userId, member.paidInCents, member.usedCents, member.netCents]), [['helen', 9000, 3000, 6000], ['andrew', 3000, 3000, 0], ['aurora', 0, 3000, -3000]]);
  assert.deepEqual(lineMap(plan.payouts), { 'null>helen': 3000 });
  assert.deepEqual(lineMap(plan.transfers), { 'aurora>helen': 3000 });
  assertSettles(plan);
});
test('settle-up: split purchases and manual expenses count for the people they were for', () => {
  const { state, groupId } = trio({ helen: 3000, andrew: 3000, aurora: 3000 });
  spend(state, groupId, 'andrew', 6000, { splitWith: ['helen', 'andrew'] });
  addManualExpense(state, 'aurora', groupId, { merchant: 'Cash dinner', amount: '30', category: 'Meals', date: '2026-11-04', splitWith: ['andrew', 'aurora'] }, today);
  const plan = settlement(state, groupId, today);
  assert.deepEqual(plan.members.map(member => [member.userId, member.paidInCents, member.usedCents]), [['helen', 3000, 3000], ['andrew', 3000, 4500], ['aurora', 6000, 1500]]);
  assert.equal(plan.walletCents, 3000);
  assertSettles(plan);
  assert.deepEqual(lineMap(plan.payouts), { 'null>aurora': 3000 });
  assert.deepEqual(lineMap(plan.transfers), { 'andrew>aurora': 1500 });
});
test('settle-up: an empty wallet leaves only transfers', () => {
  const { state, groupId } = trio({ helen: 6000 });
  spend(state, groupId, 'helen', 6000);
  const plan = settlement(state, groupId, today);
  assert.deepEqual([plan.walletCents, plan.payouts], [0, []]);
  assert.deepEqual(lineMap(plan.transfers), { 'andrew>helen': 2000, 'aurora>helen': 2000 });
  assertSettles(plan);
});
test('settle-up rounding: $10 three ways, single cents and odd payouts', () => {
  const { state, groupId } = trio({ helen: 1000 });
  spend(state, groupId, 'helen', 1000);
  assert.deepEqual(settlement(state, groupId, today).members.map(member => member.usedCents), [334, 333, 333]);
  for (let index = 0; index < 5; index++) spend(state, groupId, 'andrew', 1);
  addContribution(state, 'andrew', groupId, 1001, { now: today });
  addContribution(state, 'aurora', groupId, 7, { now: today });
  const plan = settlement(state, groupId, today);
  assert.equal(plan.walletCents, 1003);
  assertSettles(plan);
});
test('settle-up holds across 200 random ledgers, including recorded lines', () => {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = items => items[Math.floor(random() * items.length)];
  for (let round = 0; round < 200; round++) {
    const state = createSeed(today);
    Object.assign(state, { payments: [], settlements: [], contributions: [] });
    const others = state.users.filter(user => user.id !== 'helen').map(user => user.id).filter(() => random() < 0.7);
    const created = createGroup(state, 'helen', { name: `Random ${round}`, memberIds: others }, today);
    const ids = created.memberIds;
    for (let step = 0; step < 4 + Math.floor(random() * 12); step++) {
      const who = pick(ids);
      const split = ids.filter(() => random() < 0.6);
      const kind = random();
      if (kind < 0.4) addContribution(state, who, created.id, 1 + Math.floor(random() * 50000), { now: today });
      else if (kind < 0.75) {
        const room = settlement(state, created.id, today).walletCents;
        if (room > 0) spend(state, created.id, who, 1 + Math.floor(random() * room), split.length ? { splitWith: split } : {});
      } else addManualExpense(state, who, created.id, { merchant: 'Cash', amount: (1 + Math.floor(random() * 20000)) / 100 + '', category: 'Other', date: '2026-11-04', ...(split.length ? { splitWith: split } : {}) }, today);
    }
    let plan = settlement(state, created.id, today);
    assertSettles(plan, `round ${round}`);
    // Record lines one at a time (close-outs by their recipient, transfers by the payer): it always settles, and ends square.
    for (let guard = 0; guard < 20; guard++) {
      const line = pick([...plan.payouts, ...plan.transfers]);
      if (!line) break;
      recordSettlement(state, line.fromUserId ?? line.toUserId, created.id, line, today);
      const next = settlement(state, created.id, today);
      assertSettles(next, `round ${round} after recording`);
      // Paying one line never moves the close-outs offered to anyone else.
      assert.deepEqual(next.payouts.filter(item => item.toUserId !== line.toUserId), plan.payouts.filter(item => item.toUserId !== line.toUserId), `round ${round} close-outs stable`);
      plan = next;
    }
    assert.deepEqual([plan.payouts, plan.transfers], [[], []], `round ${round} ends square`);
    assert.ok(plan.members.every(member => member.outstandingCents === 0), `round ${round} everyone at zero`);
  }
});
test('recorded direct transfers survive later activity; stale amounts and wrong actors are refused', () => {
  const { state, groupId } = trio({ helen: 6000 });
  spend(state, groupId, 'helen', 6000);
  assert.throws(() => recordSettlement(state, 'andrew', groupId, { fromUserId: 'aurora', toUserId: 'helen', amountCents: 2000 }, today), { status: 403 });
  assert.throws(() => recordSettlement(state, 'helen', groupId, { fromUserId: 'aurora', toUserId: 'helen', amountCents: 1999 }, today), { status: 409, message: 'Settle-up changed. Check the new amounts.' });
  assert.throws(() => recordSettlement(state, 'jessica', groupId, { fromUserId: 'aurora', toUserId: 'helen', amountCents: 2000 }, today), { status: 404 });
  recordSettlement(state, 'aurora', groupId, { fromUserId: 'aurora', toUserId: 'helen', amountCents: 2000 }, today);
  assert.deepEqual(lineMap(settlement(state, groupId, today).transfers), { 'andrew>helen': 2000 });
  spend(state, groupId, 'helen', 300);
  addContribution(state, 'helen', groupId, 300, { now: today });
  const plan = settlement(state, groupId, today);
  assert.deepEqual(plan.members.map(member => member.outstandingCents), [2200, -2100, -100]);
  assertSettles(plan);
  assert.equal(snapshot(state, 'helen', today).groups.find(item => item.id === groupId).balanceCents, 0); // Direct transfers never touch the wallet.
});
test('members close out their own positive balance from the wallet', () => {
  const { state, groupId } = trio({ helen: 3000, andrew: 6000 });
  spend(state, groupId, 'helen', 6000);
  const plan = settlement(state, groupId, today);
  assert.deepEqual(lineMap(plan.payouts), { 'null>andrew': 3000 });
  assert.deepEqual(lineMap(plan.transfers), { 'aurora>helen': 1000, 'aurora>andrew': 1000 });
  // Not even the owner can close out someone else's balance.
  assert.throws(() => recordSettlement(state, 'helen', groupId, { fromUserId: null, toUserId: 'andrew', amountCents: 3000 }, today), { status: 403 });
  assert.throws(() => recordSettlement(state, 'andrew', groupId, { fromUserId: null, toUserId: 'andrew', amountCents: 2999 }, today), { status: 409 });
  recordSettlement(state, 'andrew', groupId, { toUserId: 'andrew', amountCents: 3000 }, today);
  const wallet = group(state, groupId);
  assert.deepEqual([wallet.balanceCents, wallet.paidOutCents], [0, 3000]);
  const after = settlement(state, groupId, today);
  assert.deepEqual([lineMap(after.payouts), lineMap(after.transfers)], [{}, lineMap(plan.transfers)]);
  assertSettles(after);
});
test('topping up by your negative balance brings you to zero and lets the people owed close out', () => {
  const { state, groupId } = trio({ helen: 6000 });
  spend(state, groupId, 'helen', 6000);
  addContribution(state, 'aurora', groupId, 2000, { now: today });
  const plan = settlement(state, groupId, today);
  assert.equal(plan.members.find(member => member.userId === 'aurora').outstandingCents, 0);
  assert.deepEqual([lineMap(plan.payouts), lineMap(plan.transfers)], [{ 'null>helen': 2000 }, { 'andrew>helen': 2000 }]);
  assertSettles(plan);
});
test('seeded settle-up shows Home and Friday transfers for Helen, and Japan payouts only', () => {
  const state = createSeed(today);
  const app = snapshot(state, 'helen', today);
  const home = app.groups.find(item => item.id === 'home-together').settlement;
  assertSettles(home);
  assert.deepEqual(home.payouts.map(line => [line.toName, line.amountCents]), [['Jessica Xu', 4590], ['Andrew Xu', 1410]]);
  assert.deepEqual(home.transfers.map(line => [line.fromName, line.toName, line.amountCents]), [['Helen Yin', 'Andrew Xu', 4078], ['Helen Yin', 'Jessica Xu', 2077]]);
  const japan = app.groups.find(item => item.id === 'japan-2027').settlement;
  assertSettles(japan);
  assert.equal(japan.transfers.length, 0);
  // Friday dinners: Helen tops up or pays directly, after already paying Aurora $5.
  const friday = app.groups.find(item => item.id === 'friday-dinners').settlement;
  assertSettles(friday);
  assert.equal(friday.members.find(member => member.userId === 'helen').outstandingCents, -1700);
  assert.deepEqual(friday.payouts.map(line => [line.toName, line.amountCents]), [['Aayush Patel', 1400]]);
  assert.deepEqual(friday.transfers.map(line => [line.fromName, line.toName, line.amountCents]), [['Helen Yin', 'Aayush Patel', 1400], ['Helen Yin', 'Aurora Shi', 300]]);
  assert.deepEqual(app.settlements.map(item => [item.kind, item.fromName, item.toName, item.groupName]), [['transfer', 'Helen Yin', 'Jessica Xu', 'Home together'], ['transfer', 'Helen Yin', 'Aurora Shi', 'Friday dinners']]);
  assert.deepEqual(snapshot(state, 'andrew', today).settlements.map(item => item.groupName), ['Home together']); // Only groups you're in.
});
test('card payments can be split; the split is stored only when it isn’t everyone', () => {
  const state = fresh();
  assert.deepEqual(pay(state, '10', { splitWith: ['aurora', 'helen'] }).splitWith, ['helen', 'aurora']);
  assert.equal(pay(state, '10', { splitWith: state.groups[0].memberIds }).splitWith, undefined);
  assert.throws(() => pay(state, '10', { splitWith: ['nobody'] }), { status: 422 });
});
