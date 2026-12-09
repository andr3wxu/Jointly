import { mkdir, readFile, writeFile, rename, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_RULES, COLOR_IDS, KIND_COLORS, suggestColor } from '../shared/model.js';
import { createSeed } from '../shared/seed.js';

export function migrateLegacy(data, now = new Date().toISOString()) {
  if (data.schemaVersion >= 2) return data;
  if (!data.group || !Array.isArray(data.members)) throw new Error('Unrecognized saved data. Refusing to overwrite it.');
  const groupId = data.group.id || 'japan-2027';
  const ownerId = data.members.find(member => /owner/i.test(member.role))?.id || data.members[0].id;
  const group = { id: groupId, name: data.group.name, kind: 'trip', ownerId, memberIds: data.members.map(member => member.id), currency: 'usd', timezone: 'Asia/Hong_Kong', rules: { ...structuredClone(DEFAULT_RULES), approvalThresholdCents: Math.round((data.group.approvalAmount ?? 250) * 100) }, createdAt: now };
  const users = data.members.map(member => ({ id: member.id, name: member.name, tone: member.tone, defaultCardId: null }));
  const cards = data.members.map((member, index) => {
    const old = data.cards?.find(card => card.memberId === member.id);
    const card = { id: old?.id || `card-${member.id}`, userId: member.id, groupId, last4: old?.last4 || ['2941', '1186', '6702', '4039', '8224'][index] || '4242', status: !old || old.status === 'active' ? 'active' : 'inactive' };
    users[index].defaultCardId = card.status === 'active' ? card.id : null;
    return card;
  });
  const legacyPayments = data.cardPayments || (data.expenses || []).map(expense => ({ ...expense, status: 'captured' }));
  const payments = legacyPayments.map(payment => {
    // Historical expense records did not always identify a spender; preserve that uncertainty.
    const memberId = payment.memberId || null;
    const timestamp = Number.isNaN(Date.parse(payment.createdAt)) ? now : new Date(payment.createdAt).toISOString();
    return { id: payment.id, groupId, userId: memberId, cardId: cards.find(card => card.userId === memberId)?.id || null, merchant: payment.merchant, amountCents: Math.round(payment.amount * 100), category: payment.category === 'Travel' ? 'Other' : payment.category, status: payment.status, reason: payment.reason || null, createdAt: timestamp, ...(payment.status === 'captured' ? { capturedAt: timestamp } : {}), legacyTimeLabel: payment.createdAt };
  });
  const contributions = data.members.map(member => ({ id: `import-${member.id}`, userId: member.id, groupId, amountCents: Math.round(member.contributed * 100), createdAt: now, source: 'imported' }));
  return { schemaVersion: 2, users, groups: [group], cards, payments, contributions, checkoutSessions: [], processedStripeSessions: data.processedStripeSessions || [] };
}

// v2 → v3: every group gets a card colour; existing balances, cards and payments are untouched.
export function migrateToV3(data) {
  if (data.schemaVersion >= 3) return data;
  const groups = [];
  for (const group of data.groups) {
    // Keep each card's current look unless a group sharing a member already has that colour.
    const neighbours = groups.filter(other => other.memberIds.some(memberId => group.memberIds.includes(memberId)));
    const preferred = KIND_COLORS[group.kind] || COLOR_IDS[0];
    const color = neighbours.some(other => other.color === preferred) ? suggestColor({ groups: neighbours }, group.memberIds) : preferred;
    groups.push({ ...group, color });
  }
  return { ...data, schemaVersion: 3, groups, settlements: data.settlements || [] };
}
export const migrate = data => migrateToV3(migrateLegacy(data));

// Writes are serialized and atomic: an interrupted write cannot truncate the wallet ledger.
export async function openStore(file = path.resolve('data/jointly.json')) {
  await mkdir(path.dirname(file), { recursive: true });
  let state;
  try {
    const original = JSON.parse(await readFile(file, 'utf8'));
    state = migrate(original);
    if (original.schemaVersion !== 3) {
      // Keep the untouched original next to the ledger before rewriting it.
      await copyFile(file, original.schemaVersion === 2 ? `${file}.pre-v3.backup` : `${file}.pre-groups.backup`);
      await writeFile(`${file}.tmp`, JSON.stringify(state, null, 2));
      await rename(`${file}.tmp`, file);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    state = createSeed();
    await writeFile(file, JSON.stringify(state, null, 2));
  }
  let queue = Promise.resolve();
  return {
    read: () => structuredClone(state),
    change(operation) {
      const job = queue.then(async () => {
        const next = structuredClone(state);
        const result = await operation(next);
        await writeFile(`${file}.tmp`, JSON.stringify(next, null, 2));
        await rename(`${file}.tmp`, file);
        state = next;
        return result;
      });
      queue = job.catch(() => {});
      return job;
    },
  };
}
