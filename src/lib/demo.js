import { createSeed } from '../../shared/seed.js';
import { snapshot, createGroup, updateGroup, colorSuggestion, updateCard, updateRules, addContribution, amountToCents, simulatePayment, decidePayment, requestCorrection, decideCorrection, addManualExpense, deleteManualExpense, recordSettlement } from '../../shared/model.js';

const key = 'jointly-wallet-demo-v4';
function read() {
  try { const saved = JSON.parse(localStorage.getItem(key)); if (saved?.schemaVersion === 3) return saved; } catch {}
  const state = createSeed();
  localStorage.setItem(key, JSON.stringify(state));
  return state;
}
export async function demoApi(path, body) {
  const state = read();
  if (path === '/app') return snapshot(state);
  if (path === '/config') return { checkoutReady: false, browserDemo: true };
  if (path.startsWith('/groups/suggested-color')) return colorSuggestion(state, 'helen', new URLSearchParams(path.split('?')[1]).get('memberIds')?.split(',').filter(Boolean));
  let result;
  if (path === '/groups') result = createGroup(state, 'helen', body);
  else if (/^\/groups\/[^/]+\/rules$/.test(path)) result = updateRules(state, 'helen', path.split('/')[2], body);
  else if (/^\/groups\/[^/]+\/settlements$/.test(path)) result = recordSettlement(state, 'helen', path.split('/')[2], body);
  else if (/^\/groups\/[^/]+\/manual-expenses$/.test(path)) { const payment = addManualExpense(state, 'helen', path.split('/')[2], body); result = { id: payment.id, status: payment.status, amountCents: payment.amountCents, merchant: payment.merchant }; }
  else if (/^\/manual-expenses\/[^/]+$/.test(path)) result = deleteManualExpense(state, 'helen', path.split('/')[2]);
  else if (/^\/groups\/[^/]+$/.test(path)) result = updateGroup(state, 'helen', path.split('/')[2], body);
  else if (/^\/card-payments\/[^/]+\/correction$/.test(path)) result = requestCorrection(state, 'helen', path.split('/')[2], body);
  else if (/^\/card-payments\/[^/]+\/correction\/decision$/.test(path)) { const correction = decideCorrection(state, 'helen', path.split('/')[2], body.decision); result = { status: correction.status, reason: correction.reason }; }
  else if (path.startsWith('/cards/')) result = updateCard(state, 'helen', path.split('/')[2], body);
  else if (path === '/card-payments') result = simulatePayment(state, 'helen', body);
  else if (/^\/card-payments\/[^/]+\/decision$/.test(path)) result = decidePayment(state, 'helen', path.split('/')[2], body.decision);
  else if (path === '/contributions') result = addContribution(state, 'helen', body.groupId, amountToCents(body.amount));
  else throw new Error('Stripe Checkout is available in the local app.');
  localStorage.setItem(key, JSON.stringify(state));
  return { app: snapshot(state), result };
}
