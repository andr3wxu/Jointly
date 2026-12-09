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
function wallet(state, groupId) {
  const contributions = state.contributions.filter(item => item.groupId === groupId);
  const captured = state.payments.filter(item => item.groupId === groupId && item.status === 'captured');
  return { contributedCents: sum(contributions), spentCents: sum(captured), balanceCents: sum(contributions) - sum(captured) };
}
function dayKey(timestamp, timezone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp));
}
function dailySpending(state, group, userId, now) {
  const date = dayKey(now, group.timezone);
  const payments = state.payments.filter(item => item.groupId === group.id && item.status === 'captured' && dayKey(item.capturedAt || item.createdAt, group.timezone) === date);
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
export function simulatePayment(state, userId, input, now = new Date().toISOString()) {
  const user = state.users.find(item => item.id === userId);
  const card = ownCard(state, userId, input.cardId || user.defaultCardId);
  const group = findGroup(state, userId, card.groupId);
  const merchant = typeof input.merchant === 'string' ? input.merchant.trim() : '';
  requireThat(merchant.length > 0 && merchant.length <= 80, 'Enter a merchant name (up to 80 characters).');
  requireThat(CATEGORIES.includes(input.category), 'Choose a valid category.');
  const payment = { id: id(), cardId: card.id, userId, groupId: group.id, merchant, amountCents: amountToCents(input.amount), category: input.category, createdAt: now };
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
  const card = state.cards.find(item => item.id === payment.cardId);
  payment.reason = decision === 'decline' ? 'Declined by the group owner.' : declineReason(state, group, card, payment, now);
  payment.status = payment.reason ? 'declined' : 'captured';
  payment.reviewedBy = userId;
  if (payment.status === 'captured') payment.capturedAt = now;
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
export function snapshot(state, userId = 'helen', now = new Date().toISOString()) {
  const user = state.users.find(item => item.id === userId);
  requireThat(user, 'User not found.', 404);
  const groups = state.groups.filter(group => group.memberIds.includes(userId)).map(group => {
    const totals = wallet(state, group.id);
    return { ...group, ...totals, canManage: group.ownerId === userId,
      ownerName: state.users.find(item => item.id === group.ownerId)?.name,
      members: group.memberIds.map(memberId => {
        const contributedCents = sum(state.contributions.filter(item => item.groupId === group.id && item.userId === memberId));
        return { ...profile(state.users.find(item => item.id === memberId)), contributedCents, role: group.ownerId === memberId ? 'Owner' : 'Member' };
      }),
      myCardId: state.cards.find(item => item.groupId === group.id && item.userId === userId)?.id,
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
  const nameOf = memberId => state.users.find(item => item.id === memberId)?.name;
  const groupNameOf = groupId => state.groups.find(item => item.id === groupId)?.name;
  // Moved payments stay visible in the group they left, so both groups can show where they went.
  const payments = state.payments.filter(item => groupIds.has(item.groupId) || groupIds.has(item.movedFrom?.groupId)).map(({ cardId, correction, movedFrom, ...payment }) => ({ ...payment,
    memberName: nameOf(payment.userId), groupName: groupNameOf(payment.groupId),
    // Shared purchase history never reveals another member's card identifier or digits.
    ...(payment.userId === userId ? { cardId, last4: state.cards.find(item => item.id === cardId)?.last4 } : {}),
    ...(correction ? { correction: { ...correction, toGroupName: groupNameOf(correction.toGroupId), requestedByName: nameOf(correction.requestedBy), decidedByName: nameOf(correction.decidedBy) } } : {}),
    ...(movedFrom ? { movedFrom: { ...movedFrom, groupName: groupNameOf(movedFrom.groupId), approvedByName: nameOf(movedFrom.approvedBy) } } : {}),
    canFlag: payment.userId === userId && payment.source !== 'manual' && payment.status === 'captured' && !movedFrom && correction?.status !== 'pending' && groupIds.has(payment.groupId) && groups.length > 1,
  }));
  const contributions = state.contributions.filter(item => groupIds.has(item.groupId)).map(item => ({ ...item, memberName: state.users.find(user => user.id === item.userId)?.name }));
  return { user: { ...profile(user), defaultCardId: user.defaultCardId }, groups, cards, payments, contributions,
    contacts: state.users.filter(item => item.id !== userId).map(profile) };
}
