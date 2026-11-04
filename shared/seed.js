import { DEFAULT_RULES } from './model.js';

export function createSeed(now = new Date().toISOString()) {
  const users = [
    ['helen', 'Helen Yin', 'peach'], ['jessica', 'Jessica Xu', 'lilac'],
    ['aayush', 'Aayush Patel', 'mint'], ['andrew', 'Andrew Xu', 'gold'], ['aurora', 'Aurora Shi', 'rose'],
  ].map(([id, name, tone]) => ({ id, name, tone, defaultCardId: `japan-${id}` }));
  const japan = { id: 'japan-2027', name: 'Japan 2027', kind: 'trip', ownerId: 'helen', memberIds: users.map(user => user.id), currency: 'usd', timezone: 'Asia/Hong_Kong', rules: structuredClone(DEFAULT_RULES), createdAt: now };
  const home = { id: 'home-together', name: 'Home together', kind: 'home', ownerId: 'jessica', memberIds: ['helen', 'jessica', 'andrew'], currency: 'usd', timezone: 'Asia/Hong_Kong', rules: { ...structuredClone(DEFAULT_RULES), approvalThresholdCents: 10000, allowedCategories: ['Groceries', 'Other'] }, createdAt: now };
  const cards = users.map((user, index) => ({ id: `japan-${user.id}`, groupId: japan.id, userId: user.id, last4: ['2941', '1186', '6702', '4039', '8224'][index], status: 'active' }));
  cards.push(...home.memberIds.map((userId, index) => ({ id: `home-${userId}`, groupId: home.id, userId, last4: String(7308 + index), status: 'active' })));
  const contributions = users.map((user, index) => ({ id: `contribution-${user.id}`, groupId: japan.id, userId: user.id, amountCents: [120000, 90000, 95000, 70000, 75000][index], source: 'demo', createdAt: now }));
  contributions.push(...home.memberIds.map(userId => ({ id: `home-fund-${userId}`, userId, groupId: home.id, amountCents: 20000, source: 'demo', createdAt: now })));
  const payments = [
    ['sushi', 'helen', 'Dinner at Sushi Saito', 24000, 'Meals'],
    ['rail', 'aayush', 'Bullet train to Kyoto', 18000, 'Transit'],
    ['breakfast', 'aurora', 'Hotel breakfast', 6500, 'Meals'],
    ['lounge', 'andrew', 'Airport lounge', 8500, 'Activities'],
  ].map(([id, userId, merchant, amountCents, category]) => ({ id, userId, cardId: `japan-${userId}`, groupId: japan.id, merchant, amountCents, category, status: 'captured', createdAt: now, capturedAt: now }));
  return { schemaVersion: 2, users, groups: [japan, home], cards, contributions, payments, processedStripeSessions: [], checkoutSessions: [] };
}
