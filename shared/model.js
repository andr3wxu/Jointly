export const CATEGORIES = ['Meals', 'Transit', 'Lodging', 'Activities', 'Groceries', 'Other'];
// Card colours. Each group's card also carries a pattern from its kind and its name, so colour is never the only signal.
export const GROUP_COLORS = [
  { id: 'lilac', label: 'Lilac' }, { id: 'sage', label: 'Sage' }, { id: 'ocean', label: 'Ocean' }, { id: 'coral', label: 'Coral' },
  { id: 'amber', label: 'Amber' }, { id: 'rose', label: 'Rose' }, { id: 'teal', label: 'Teal' }, { id: 'slate', label: 'Slate' },
];
export const COLOR_IDS = GROUP_COLORS.map(color => color.id);
export const KIND_COLORS = { trip: 'lilac', home: 'sage', everyday: 'ocean' };
export const DEFAULT_RULES = {
  transactionLimitCents: 100000,
  dailyMemberLimitCents: 150000,
  dailyWalletLimitCents: 300000,
  approvalThresholdCents: 25000,
  allowedCategories: [...CATEGORIES],
};

export class AppError extends Error {
  constructor(message, status = 422) { super(message); this.status = status; }
}
const requireThat = (condition, message, status) => { if (!condition) throw new AppError(message, status); };
const id = () => crypto.randomUUID();
const sum = items => items.reduce((total, item) => total + item.amountCents, 0);
const profile = user => ({ id: user.id, name: user.name, initial: user.name[0], tone: user.tone });
export function amountToCents(value) {
  requireThat((typeof value === 'string' || typeof value === 'number') && /^\d+(\.\d{1,2})?$/.test(String(value)), 'Enter a positive amount with up to two decimal places.');
  const cents = Math.round(Number(value) * 100);
  requireThat(Number.isSafeInteger(cents) && cents > 0 && cents <= 100000000, 'Amount must be between $0.01 and $1,000,000.');
  return cents;
}
export function findGroup(state, userId, groupId) {
  const group = state.groups.find(item => item.id === groupId && item.memberIds.includes(userId));
  requireThat(group, 'Group not found.', 404);
  return group;
}
export function ownCard(state, userId, cardId) {
  const card = state.cards.find(item => item.id === cardId && item.userId === userId);
  requireThat(card, 'Card not found.', 404);
  findGroup(state, userId, card.groupId);
  return card;
}
// The colour least used across every group the given members already belong to; ties follow palette order.
export function suggestColor(state, memberIds) {
  const usage = Object.fromEntries(COLOR_IDS.map(color => [color, 0]));
  for (const group of state.groups) if (group.memberIds.some(memberId => memberIds.includes(memberId)) && usage[group.color] !== undefined) usage[group.color]++;
  return COLOR_IDS.reduce((best, color) => usage[color] < usage[best] ? color : best, COLOR_IDS[0]);
}
export function colorSuggestion(state, userId, memberIds) {
  const invited = Array.isArray(memberIds) ? memberIds : [];
  requireThat(invited.every(value => state.users.some(user => user.id === value)), 'Choose existing demo members.');
  return { color: suggestColor(state, [...new Set([userId, ...invited])]) };
}
const isManual = payment => payment.source === 'manual';
const DAY_MS = 24 * 60 * 60 * 1000;
const settlementsIn = (state, groupId) => (state.settlements || []).filter(item => item.groupId === groupId);
function wallet(state, groupId) {
  const contributions = state.contributions.filter(item => item.groupId === groupId);
  const captured = state.payments.filter(item => item.groupId === groupId && item.status === 'captured');
  // Manual expenses were paid outside the card, so they never draw from the wallet.
  const card = captured.filter(item => !isManual(item));
  // Settle-up refunds (payouts and completed top-ups) leave the wallet; direct transfers between members never touch it.
  const paidOut = settlementsIn(state, groupId).filter(item => item.status === 'completed' && item.kind !== 'transfer');
  return { contributedCents: sum(contributions), spentCents: sum(card), manualCents: sum(captured.filter(isManual)), paidOutCents: sum(paidOut), balanceCents: sum(contributions) - sum(card) - sum(paidOut) };
}
function dayKey(timestamp, timezone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp));
}
function dailySpending(state, group, userId, now) {
  const date = dayKey(now, group.timezone);
  const payments = state.payments.filter(item => item.groupId === group.id && item.status === 'captured' && !isManual(item) && dayKey(item.capturedAt || item.createdAt, group.timezone) === date);
  return { walletCents: sum(payments), memberCents: sum(payments.filter(item => item.userId === userId)) };
}
function declineReason(state, group, card, payment, now) {
  const rules = group.rules;
  const spent = dailySpending(state, group, card.userId, now);
  if (card.status !== 'active') return 'This card is inactive.';
  if (!rules.allowedCategories.includes(payment.category)) return `${payment.category} is not allowed by this group’s rules.`;
  if (payment.amountCents > rules.transactionLimitCents) return 'This payment exceeds the group’s per-payment limit.';
  if (payment.amountCents + spent.memberCents > rules.dailyMemberLimitCents) return 'This payment exceeds your daily spending limit for this group.';
  if (payment.amountCents + spent.walletCents > rules.dailyWalletLimitCents) return 'This payment exceeds the wallet’s daily spending limit.';
  if (payment.amountCents > wallet(state, group.id).balanceCents) return 'There is not enough money in this group’s wallet.';
  return null;
}
export function createGroup(state, userId, input, now = new Date().toISOString()) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  requireThat(name.length >= 2 && name.length <= 60, 'Use a group name between 2 and 60 characters.');
  const invited = Array.isArray(input.memberIds) ? input.memberIds : [];
  requireThat(invited.every(value => state.users.some(user => user.id === value)), 'Choose existing demo members.');
  const groupId = id();
  const memberIds = [...new Set([userId, ...invited])];
  const color = COLOR_IDS.includes(input.color) ? input.color : suggestColor(state, memberIds);
  const group = { id: groupId, name, kind: ['trip', 'home', 'everyday'].includes(input.kind) ? input.kind : 'trip', color, currency: 'usd', timezone: 'Asia/Hong_Kong', ownerId: userId, memberIds, rules: structuredClone(DEFAULT_RULES), createdAt: now };
  state.groups.push(group);
  for (const memberId of group.memberIds) {
    const card = { id: id(), userId: memberId, groupId, last4: String(1000 + Math.floor(Math.random() * 9000)), status: 'active' };
    state.cards.push(card);
    const user = state.users.find(item => item.id === memberId);
    if (!user.defaultCardId) user.defaultCardId = card.id;
  }
  return group;
}
export function updateGroup(state, userId, groupId, input) {
  const group = findGroup(state, userId, groupId);
  requireThat(group.ownerId === userId, 'Only the group owner can change the card colour.', 403);
  requireThat(COLOR_IDS.includes(input?.color), 'Choose one of the card colours.');
  group.color = input.color;
  return group;
}
export function updateRules(state, userId, groupId, input) {
  const group = findGroup(state, userId, groupId);
  requireThat(group.ownerId === userId, 'Only the group owner can change spending rules.', 403);
  const next = {};
  for (const key of ['transactionLimitCents', 'dailyMemberLimitCents', 'dailyWalletLimitCents']) {
    requireThat(Number.isSafeInteger(input[key]) && input[key] > 0 && input[key] <= 100000000, 'Spending limits must be positive amounts up to $1,000,000.');
    next[key] = input[key];
  }
  requireThat(input.approvalThresholdCents === null || (Number.isSafeInteger(input.approvalThresholdCents) && input.approvalThresholdCents > 0 && input.approvalThresholdCents <= 100000000), 'Enter a valid approval threshold.');
  requireThat(Array.isArray(input.allowedCategories) && input.allowedCategories.every(value => CATEGORIES.includes(value)), 'Select valid spending categories.');
  next.approvalThresholdCents = input.approvalThresholdCents;
  next.allowedCategories = [...new Set(input.allowedCategories)];
  group.rules = next;
  return group;
}
export function updateCard(state, userId, cardId, input) {
  const card = ownCard(state, userId, cardId);
  const user = state.users.find(item => item.id === userId);
  if (input.status !== undefined) {
    requireThat(['active', 'inactive'].includes(input.status), 'Invalid card status.');
    card.status = input.status;
    if (card.status === 'inactive' && user.defaultCardId === card.id) {
      user.defaultCardId = state.cards.find(item => item.userId === userId && item.status === 'active')?.id || null;
    }
    if (card.status === 'active' && !user.defaultCardId) user.defaultCardId = card.id;
  }
  if (input.makeDefault === true) {
    requireThat(card.status === 'active', 'Activate this card before making it the default.');
    user.defaultCardId = card.id;
  }
  return card;
}
export function addContribution(state, userId, groupId, amountCents, { sessionId = null, now = new Date().toISOString(), source = 'demo' } = {}) {
  findGroup(state, userId, groupId);
  requireThat(Number.isSafeInteger(amountCents) && amountCents > 0, 'Invalid contribution amount.');
  if (sessionId && state.processedStripeSessions.includes(sessionId)) return false;
  state.contributions.unshift({ id: id(), userId, groupId, amountCents, source, createdAt: now });
  if (sessionId) state.processedStripeSessions.push(sessionId);
  return true;
}
// Who shares a purchase: a non-empty subset of the group's members, stored only when it isn't everyone.
export function parseSplit(group, value) {
  if (value === undefined || value === null) return undefined;
  requireThat(Array.isArray(value) && value.length > 0 && value.every(memberId => group.memberIds.includes(memberId)), 'Split with at least one member of this group.');
  const members = group.memberIds.filter(memberId => value.includes(memberId));
  return members.length === group.memberIds.length ? undefined : members;
}
function parseSpentOn(value, group, now) {
  requireThat(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value, 'Enter the date as YYYY-MM-DD.');
  const today = dayKey(now, group.timezone);
  requireThat(value <= today, 'The date can’t be in the future.');
  requireThat(value >= `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`, 'The date can’t be more than a year ago.');
  return value;
}
export function addManualExpense(state, userId, groupId, input = {}, now = new Date().toISOString()) {
  const group = findGroup(state, userId, groupId);
  const merchant = typeof input.merchant === 'string' ? input.merchant.trim() : '';
  requireThat(merchant.length > 0 && merchant.length <= 80, 'Enter a merchant name (up to 80 characters).');
  requireThat(CATEGORIES.includes(input.category), 'Choose a valid category.');
  requireThat(group.rules.allowedCategories.includes(input.category), `${input.category} isn’t allowed in this group.`);
  const amountCents = amountToCents(input.amount);
  const spentOn = parseSpentOn(input.date, group, now);
  requireThat(input.note === undefined || input.note === null || typeof input.note === 'string', 'Enter the note as text.');
  const note = input.note?.trim() || '';
  requireThat(note.length <= 200, 'Keep the note to 200 characters.');
  const splitWith = parseSplit(group, input.splitWith);
  const needsApproval = group.rules.approvalThresholdCents !== null && amountCents >= group.rules.approvalThresholdCents;
  // The payer is always the actor; any paidByUserId in the request is ignored.
  const payment = { id: id(), source: 'manual', cardId: null, userId, paidByUserId: userId, groupId: group.id, merchant, amountCents, category: input.category, spentOn,
    ...(note ? { note } : {}), ...(splitWith ? { splitWith } : {}), status: needsApproval ? 'requires_approval' : 'captured', reason: null, createdAt: now,
    ...(needsApproval ? {} : { capturedAt: `${spentOn}T12:00:00.000Z` }) };
  state.payments.unshift(payment);
  return payment;
}
function canDeleteExpense(state, userId, payment, now) {
  if (!isManual(payment)) return false;
  const group = state.groups.find(item => item.id === payment.groupId);
  if (group?.ownerId === userId) return true;
  return payment.paidByUserId === userId && (payment.status === 'requires_approval' || Date.parse(now) - Date.parse(payment.createdAt) < DAY_MS);
}
export function deleteManualExpense(state, userId, paymentId, now = new Date().toISOString()) {
  const payment = findPayment(state, userId, paymentId);
  requireThat(isManual(payment), 'Only manually added expenses can be deleted.', 409);
  const owner = state.groups.find(item => item.id === payment.groupId).ownerId === userId;
  requireThat(owner || payment.paidByUserId === userId, 'Only the person who added this expense or the group owner can delete it.', 403);
  requireThat(canDeleteExpense(state, userId, payment, now), 'You can delete your own expense within 24 hours.', 403);
  state.payments = state.payments.filter(item => item.id !== payment.id);
  return { id: payment.id, deleted: true };
}
export function simulatePayment(state, userId, input, now = new Date().toISOString()) {
  const user = state.users.find(item => item.id === userId);
  const card = ownCard(state, userId, input.cardId || user.defaultCardId);
  const group = findGroup(state, userId, card.groupId);
  const merchant = typeof input.merchant === 'string' ? input.merchant.trim() : '';
  requireThat(merchant.length > 0 && merchant.length <= 80, 'Enter a merchant name (up to 80 characters).');
  requireThat(CATEGORIES.includes(input.category), 'Choose a valid category.');
  const splitWith = parseSplit(group, input.splitWith);
  const payment = { id: id(), cardId: card.id, userId, groupId: group.id, merchant, amountCents: amountToCents(input.amount), category: input.category, ...(splitWith ? { splitWith } : {}), createdAt: now };
  payment.reason = declineReason(state, group, card, payment, now);
  payment.status = payment.reason ? 'declined' : group.rules.approvalThresholdCents !== null && payment.amountCents >= group.rules.approvalThresholdCents ? 'requires_approval' : 'captured';
  if (payment.status === 'captured') payment.capturedAt = now;
  state.payments.unshift(payment);
  return payment;
}
export function decidePayment(state, userId, paymentId, decision, now = new Date().toISOString()) {
  const payment = state.payments.find(item => item.id === paymentId);
  requireThat(payment, 'Payment not found.', 404);
  const group = findGroup(state, userId, payment.groupId);
  requireThat(group.ownerId === userId, 'Only this group’s owner can review payments.', 403);
  requireThat(payment.status === 'requires_approval', 'This payment has already been resolved.', 409);
  requireThat(['approve', 'decline'].includes(decision), 'Choose approve or decline.');
  if (decision === 'decline') payment.reason = 'Declined by the group owner.';
  // Manual expenses were already paid elsewhere: only the category rule applies, not card limits or the wallet balance.
  else if (isManual(payment)) payment.reason = group.rules.allowedCategories.includes(payment.category) ? null : `${payment.category} isn’t allowed in this group.`;
  else payment.reason = declineReason(state, group, state.cards.find(item => item.id === payment.cardId), payment, now);
  payment.status = payment.reason ? 'declined' : 'captured';
  payment.reviewedBy = userId;
  if (payment.status === 'captured') payment.capturedAt = isManual(payment) ? `${payment.spentOn}T12:00:00.000Z` : now;
  return payment;
}
function findPayment(state, userId, paymentId) {
  const payment = state.payments.find(item => item.id === paymentId);
  requireThat(payment, 'Payment not found.', 404);
  findGroup(state, userId, payment.groupId);
  return payment;
}
export function requestCorrection(state, userId, paymentId, input, now = new Date().toISOString()) {
  const payment = findPayment(state, userId, paymentId);
  requireThat(payment.userId === userId, 'Only the person who made this payment can move it.', 403);
  requireThat(payment.source !== 'manual' && payment.status === 'captured', 'Only completed card payments can be moved.', 409);
  requireThat(!payment.movedFrom, 'This payment has already been moved.', 409);
  requireThat(payment.correction?.status !== 'pending', 'A move is already waiting for review.', 409);
  const target = findGroup(state, userId, input?.toGroupId);
  requireThat(target.id !== payment.groupId, 'Choose a different group.');
  payment.correction = { toGroupId: target.id, requestedBy: userId, requestedAt: now, status: 'pending' };
  return payment.correction;
}
export function decideCorrection(state, userId, paymentId, decision, now = new Date().toISOString()) {
  const payment = findPayment(state, userId, paymentId);
  const group = state.groups.find(item => item.id === payment.groupId);
  requireThat(payment.correction?.status === 'pending', 'This move has already been resolved.', 409);
  requireThat(group.ownerId === userId, 'Only this group’s owner can review a move.', 403);
  requireThat(['approve', 'decline'].includes(decision), 'Choose approve or decline.');
  const correction = payment.correction;
  const target = state.groups.find(item => item.id === correction.toGroupId);
  let reason = decision === 'decline' ? 'Declined by the group owner.' : null;
  if (!reason && !target) reason = 'That group no longer exists.';
  else if (!reason && !target.rules.allowedCategories.includes(payment.category)) reason = `${payment.category} isn’t allowed in ${target.name}.`;
  else if (!reason && payment.amountCents > wallet(state, target.id).balanceCents) reason = `${target.name}’s wallet can’t cover this payment.`;
  Object.assign(correction, { status: reason ? 'declined' : 'approved', decidedBy: userId, decidedAt: now, ...(reason ? { reason } : {}) });
  if (!reason) {
    // The card that was actually used stays on record; only the wallet that pays changes.
    payment.movedFrom = { groupId: group.id, approvedBy: userId, approvedAt: now };
    payment.groupId = target.id;
  }
  return correction;
}
// Settle-up. Each member's net is what they paid in (contributions and manual expenses they paid)
// minus their share of every completed purchase. Nets always add up to the wallet balance, so the
// wallet is paid back first and member-to-member transfers settle the rest.
export function settlement(state, groupId, now = new Date().toISOString()) {
  const group = state.groups.find(item => item.id === groupId);
  requireThat(group, 'Group not found.', 404);
  const ids = group.memberIds;
  // The parts of each member's balance, kept separately so the UI can show how it adds up.
  const rows = Object.fromEntries(ids.map(memberId => [memberId, { userId: memberId, paidInCents: 0, usedCents: 0, contributedCents: 0, spentCents: 0, manualCents: 0, paidBackCents: 0, directCents: 0 }]));
  for (const item of state.contributions) if (item.groupId === groupId && rows[item.userId]) { rows[item.userId].paidInCents += item.amountCents; rows[item.userId].contributedCents += item.amountCents; }
  for (const payment of state.payments) {
    if (payment.groupId !== groupId || payment.status !== 'captured') continue;
    const manual = isManual(payment);
    if (manual && rows[payment.paidByUserId]) { rows[payment.paidByUserId].paidInCents += payment.amountCents; rows[payment.paidByUserId].manualCents += payment.amountCents; }
    const split = ids.filter(memberId => !payment.splitWith || payment.splitWith.includes(memberId));
    const people = split.length ? split : ids;
    // Equal shares; leftover cents go one each to the first participants in member order.
    const each = Math.floor(payment.amountCents / people.length);
    people.forEach((memberId, index) => {
      const share = each + (index < payment.amountCents % people.length ? 1 : 0);
      rows[memberId].usedCents += share;
      rows[memberId][manual ? 'manualCents' : 'spentCents'] += manual ? -share : share;
    });
  }
  const members = ids.map(memberId => {
    const row = rows[memberId];
    const netCents = row.paidInCents - row.usedCents;
    return { ...row, netCents, outstandingCents: netCents };
  });
  const byId = Object.fromEntries(members.map(member => [member.userId, member]));
  const recorded = settlementsIn(state, groupId);
  for (const item of recorded.filter(entry => entry.status === 'completed')) {
    if (item.kind === 'transfer' && byId[item.fromUserId]) { byId[item.fromUserId].outstandingCents += item.amountCents; byId[item.fromUserId].directCents += item.amountCents; }
    if (byId[item.toUserId]) { byId[item.toUserId].outstandingCents -= item.amountCents; byId[item.toUserId][item.kind === 'transfer' ? 'directCents' : 'paidBackCents'] += item.kind === 'transfer' ? -item.amountCents : item.amountCents; }
  }
  const walletCents = wallet(state, groupId).balanceCents;
  // Close-outs: the wallet pays back whoever is owed most first, levelling them down. The split uses
  // balances before direct payments between members, so paying one line never moves the others; then
  // no one is offered more than their current balance, and anything held back goes to whoever has room.
  const fill = (entries, amount) => {
    const result = {};
    const owed = entries.filter(([, cents]) => cents > 0).sort((a, b) => b[1] - a[1] || ids.indexOf(a[0]) - ids.indexOf(b[0]));
    if (amount <= 0 || !owed.length) return result;
    let total = 0, count = 0;
    for (const [, cents] of owed) {
      total += cents; count++;
      if ((total - amount) / count >= (owed[count]?.[1] ?? 0)) break;
    }
    const level = Math.max(0, Math.floor((total - amount) / count));
    let extra = total - amount - level * count;
    for (let index = count - 1; index >= 0; index--, extra--) result[owed[index][0]] = Math.max(0, owed[index][1] - level - (extra > 0 ? 1 : 0));
    return result;
  };
  const payoutOf = Object.fromEntries(ids.map(memberId => [memberId, 0]));
  const first = fill(members.map(member => [member.userId, member.contributedCents - member.spentCents + member.manualCents - member.paidBackCents]), walletCents);
  for (const member of members) payoutOf[member.userId] = Math.min(first[member.userId] || 0, Math.max(0, member.outstandingCents));
  const heldBack = walletCents - Object.values(payoutOf).reduce((total, cents) => total + cents, 0);
  const second = fill(members.map(member => [member.userId, member.outstandingCents - payoutOf[member.userId]]), heldBack);
  for (const [memberId, cents] of Object.entries(second)) payoutOf[memberId] += cents;
  const payouts = ids.filter(memberId => payoutOf[memberId] > 0).map(memberId => ({ fromUserId: null, toUserId: memberId, amountCents: payoutOf[memberId] }));
  // What's left is settled between members: exact pairs first, then largest debtor to largest creditor (at most n−1 lines).
  const left = Object.fromEntries(members.map(member => [member.userId, member.outstandingCents - payoutOf[member.userId]]));
  const transfers = [];
  const settle = (from, to) => { const amountCents = Math.min(-left[from], left[to]); transfers.push({ fromUserId: from, toUserId: to, amountCents }); left[from] += amountCents; left[to] -= amountCents; };
  for (const from of ids) {
    const to = ids.find(memberId => left[from] < 0 && left[memberId] === -left[from]);
    if (to) settle(from, to);
  }
  const largest = sign => ids.filter(memberId => sign * left[memberId] > 0).sort((a, b) => sign * (left[b] - left[a]) || ids.indexOf(a) - ids.indexOf(b))[0];
  for (let from = largest(-1), to = largest(1); from && to; from = largest(-1), to = largest(1)) settle(from, to);
  return { walletCents, members, payouts, transfers };
}
export function recordSettlement(state, userId, groupId, input = {}, now = new Date().toISOString()) {
  const group = findGroup(state, userId, groupId);
  const fromUserId = input.fromUserId ?? null;
  const { toUserId, amountCents } = input;
  // A wallet payout is a member closing out their own positive balance.
  if (fromUserId === null) requireThat(toUserId === userId, 'Only you can close out your own balance.', 403);
  else requireThat(userId === fromUserId || userId === toUserId, 'Only the two people in this transfer can mark it as paid.', 403);
  const plan = settlement(state, groupId, now);
  const line = (fromUserId === null ? plan.payouts : plan.transfers).find(item => item.fromUserId === fromUserId && item.toUserId === toUserId);
  requireThat(line && line.amountCents === amountCents, 'Settle-up changed. Check the new amounts.', 409);
  state.settlements ||= [];
  const record = { id: id(), groupId, kind: fromUserId ? 'transfer' : 'payout', fromUserId, toUserId, amountCents, status: 'completed', recordedBy: userId, createdAt: now, completedAt: now };
  state.settlements.push(record);
  return record;
}
export function snapshot(state, userId = 'helen', now = new Date().toISOString()) {
  const user = state.users.find(item => item.id === userId);
  requireThat(user, 'User not found.', 404);
  const nameOf = memberId => state.users.find(item => item.id === memberId)?.name;
  const named = item => ({ ...item, fromName: item.fromUserId ? nameOf(item.fromUserId) : null, toName: nameOf(item.toUserId) });
  const groups = state.groups.filter(group => group.memberIds.includes(userId)).map(group => {
    const totals = wallet(state, group.id);
    const plan = settlement(state, group.id, now);
    return { ...group, ...totals, canManage: group.ownerId === userId,
      ownerName: state.users.find(item => item.id === group.ownerId)?.name,
      members: group.memberIds.map(memberId => {
        const contributedCents = sum(state.contributions.filter(item => item.groupId === group.id && item.userId === memberId));
        return { ...profile(state.users.find(item => item.id === memberId)), contributedCents, role: group.ownerId === memberId ? 'Owner' : 'Member' };
      }),
      myCardId: state.cards.find(item => item.groupId === group.id && item.userId === userId)?.id,
      settlement: { ...plan, members: plan.members.map(member => ({ ...member, name: nameOf(member.userId) })), payouts: plan.payouts.map(named), transfers: plan.transfers.map(named) },
      pendingCount: state.payments.filter(item => item.groupId === group.id && (item.status === 'requires_approval' || item.correction?.status === 'pending')).length,
    };
  });
  const groupIds = new Set(groups.map(group => group.id));
  const cards = state.cards.filter(card => card.userId === userId && groupIds.has(card.groupId)).map(card => {
    const group = groups.find(item => item.id === card.groupId);
    const spent = dailySpending(state, group, userId, now);
    return { ...card, ownerName: user.name, groupName: group.name, kind: group.kind, color: group.color, balanceCents: group.balanceCents,
      isDefault: user.defaultCardId === card.id, spentTodayCents: spent.memberCents,
      availableTodayCents: Math.max(0, Math.min(group.rules.dailyMemberLimitCents - spent.memberCents, group.rules.dailyWalletLimitCents - spent.walletCents, group.balanceCents)),
    };
  });
  const groupNameOf = groupId => state.groups.find(item => item.id === groupId)?.name;
  // Moved payments stay visible in the group they left, so both groups can show where they went.
  const payments = state.payments.filter(item => groupIds.has(item.groupId) || groupIds.has(item.movedFrom?.groupId)).map(({ cardId, correction, movedFrom, ...payment }) => ({ ...payment,
    memberName: nameOf(payment.userId), groupName: groupNameOf(payment.groupId),
    // Shared purchase history never reveals another member's card identifier or digits.
    ...(payment.userId === userId ? { cardId, last4: state.cards.find(item => item.id === cardId)?.last4 } : {}),
    ...(correction ? { correction: { ...correction, toGroupName: groupNameOf(correction.toGroupId), requestedByName: nameOf(correction.requestedBy), decidedByName: nameOf(correction.decidedBy) } } : {}),
    ...(movedFrom ? { movedFrom: { ...movedFrom, groupName: groupNameOf(movedFrom.groupId), approvedByName: nameOf(movedFrom.approvedBy) } } : {}),
    ...(isManual(payment) ? { paidByName: nameOf(payment.paidByUserId) } : {}),
    canDelete: canDeleteExpense(state, userId, payment, now),
    canFlag: payment.userId === userId && payment.source !== 'manual' && payment.status === 'captured' && !movedFrom && correction?.status !== 'pending' && groupIds.has(payment.groupId) && groups.length > 1,
  }));
  const contributions = state.contributions.filter(item => groupIds.has(item.groupId)).map(item => ({ ...item, memberName: state.users.find(user => user.id === item.userId)?.name }));
  const settlements = (state.settlements || []).filter(item => groupIds.has(item.groupId) && item.status === 'completed').map(item => ({ ...named(item), groupName: groupNameOf(item.groupId), recordedByName: nameOf(item.recordedBy) }));
  return { user: { ...profile(user), defaultCardId: user.defaultCardId }, groups, cards, payments, contributions, settlements,
    contacts: state.users.filter(item => item.id !== userId).map(profile) };
}
