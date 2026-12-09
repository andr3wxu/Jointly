import { DEFAULT_RULES } from './model.js';

export function createSeed(now = new Date().toISOString()) {
  const users = [
    ['helen', 'Helen Yin', 'peach'], ['jessica', 'Jessica Xu', 'lilac'],
    ['aayush', 'Aayush Patel', 'mint'], ['andrew', 'Andrew Xu', 'gold'], ['aurora', 'Aurora Shi', 'rose'],
  ].map(([id, name, tone]) => ({ id, name, tone, defaultCardId: `japan-${id}` }));
  const japan = { id: 'japan-2027', name: 'Japan 2027', kind: 'trip', color: 'lilac', ownerId: 'helen', memberIds: users.map(user => user.id), currency: 'usd', timezone: 'Asia/Hong_Kong', rules: structuredClone(DEFAULT_RULES), createdAt: now };
  const home = { id: 'home-together', name: 'Home together', kind: 'home', color: 'sage', ownerId: 'jessica', memberIds: ['helen', 'jessica', 'andrew'], currency: 'usd', timezone: 'Asia/Hong_Kong', rules: { ...structuredClone(DEFAULT_RULES), approvalThresholdCents: 10000, allowedCategories: ['Groceries', 'Other'] }, createdAt: now };
  // An everyday group that's almost spent: Helen put in least, so she can top up to settle or pay people directly.
  const friday = { id: 'friday-dinners', name: 'Friday dinners', kind: 'everyday', color: 'amber', ownerId: 'aayush', memberIds: ['helen', 'aayush', 'aurora'], currency: 'usd', timezone: 'Asia/Hong_Kong', rules: structuredClone(DEFAULT_RULES), createdAt: now };
  const cards = users.map((user, index) => ({ id: `japan-${user.id}`, groupId: japan.id, userId: user.id, last4: ['2941', '1186', '6702', '4039', '8224'][index], status: 'active' }));
  cards.push(...home.memberIds.map((userId, index) => ({ id: `home-${userId}`, groupId: home.id, userId, last4: String(7308 + index), status: 'active' })));
  cards.push(...friday.memberIds.map((userId, index) => ({ id: `friday-${userId}`, groupId: friday.id, userId, last4: String(5521 + index * 17), status: 'active' })));
  const contributions = users.map((user, index) => ({ id: `contribution-${user.id}`, groupId: japan.id, userId: user.id, amountCents: [120000, 90000, 95000, 70000, 75000][index], source: 'demo', createdAt: now }));
  // Uneven Home contributions and a nearly spent wallet, so balances show close-outs and direct transfers.
  contributions.push(...[['helen', 10000], ['jessica', 25000], ['andrew', 20000]].map(([userId, amountCents]) => ({ id: `home-fund-${userId}`, userId, groupId: home.id, amountCents, source: 'demo', createdAt: now })));
  contributions.push(...[['helen', 3000], ['aayush', 8000], ['aurora', 6000]].map(([userId, amountCents]) => ({ id: `friday-fund-${userId}`, userId, groupId: friday.id, amountCents, source: 'demo', createdAt: now })));
  const payments = [
    ['sushi', 'helen', 'Dinner at Sushi Saito', 24000, 'Meals'],
    ['rail', 'aayush', 'Bullet train to Kyoto', 18000, 'Transit'],
    ['breakfast', 'aurora', 'Hotel breakfast', 6500, 'Meals'],
    ['lounge', 'andrew', 'Airport lounge', 8500, 'Activities'],
    ['grocery-run', 'andrew', 'Lawson grocery run', 4200, 'Groceries'],
    ['supermarket', 'helen', 'Neighbourhood supermarket', 3800, 'Groceries'],
  ].map(([id, userId, merchant, amountCents, category]) => ({ id, userId, cardId: `japan-${userId}`, groupId: japan.id, merchant, amountCents, category, status: 'captured', createdAt: now, capturedAt: now }));
  payments.push(...[
    ['big-shop', 'jessica', 'Monthly grocery shop', 26500, 'Groceries'],
    ['internet', 'helen', 'Internet and utilities', 18700, 'Other'],
  ].map(([id, userId, merchant, amountCents, category]) => ({ id, userId, cardId: `home-${userId}`, groupId: home.id, merchant, amountCents, category, status: 'captured', reviewedBy: 'jessica', createdAt: now, capturedAt: now })));
  payments.push(...[
    ['bao-house', 'aayush', 'Dinner at Bao House', 9000, 'Meals'],
    ['board-games', 'aurora', 'Board game café', 6600, 'Activities'],
  ].map(([id, userId, merchant, amountCents, category]) => ({ id, userId, cardId: `friday-${userId}`, groupId: friday.id, merchant, amountCents, category, status: 'captured', createdAt: now, capturedAt: now })));
  // Wrong-card examples: one move waiting for Helen (Japan's owner) and one she already approved.
  const byId = Object.fromEntries(payments.map(payment => [payment.id, payment]));
  byId.breakfast.splitWith = ['helen', 'aurora'];
  byId['grocery-run'].correction = { toGroupId: home.id, requestedBy: 'andrew', requestedAt: now, status: 'pending' };
  Object.assign(byId.supermarket, { groupId: home.id, correction: { toGroupId: home.id, requestedBy: 'helen', requestedAt: now, status: 'approved', decidedBy: 'helen', decidedAt: now }, movedFrom: { groupId: japan.id, approvedBy: 'helen', approvedAt: now } });
  // Manual expenses: paid outside the card, so they show in activity but never draw from the wallet.
  const spentOn = now.slice(0, 10);
  const manual = { source: 'manual', cardId: null, status: 'captured', reason: null, spentOn, createdAt: now, capturedAt: `${spentOn}T12:00:00.000Z` };
  payments.push(
    { ...manual, id: 'cash-taxi', userId: 'aurora', paidByUserId: 'aurora', groupId: japan.id, merchant: 'Taxi from Haneda', amountCents: 5600, category: 'Transit', note: 'Paid in cash, the card reader was down.' },
    { ...manual, id: 'hardware-store', userId: 'andrew', paidByUserId: 'andrew', groupId: home.id, merchant: 'Hardware store', amountCents: 3640, category: 'Other', note: 'Shelf brackets for the shared room.', splitWith: ['helen', 'andrew'] },
  );
  return { schemaVersion: 3, users, groups: [japan, home, friday], cards, contributions, payments, settlements: [{ id: 'paid-jessica', groupId: home.id, kind: 'transfer', fromUserId: 'helen', toUserId: 'jessica', amountCents: 2000, status: 'completed', recordedBy: 'jessica', createdAt: now, completedAt: now }, { id: 'paid-aurora', groupId: friday.id, kind: 'transfer', fromUserId: 'helen', toUserId: 'aurora', amountCents: 500, status: 'completed', recordedBy: 'aurora', createdAt: now, completedAt: now }], processedStripeSessions: [], checkoutSessions: [] };
}
