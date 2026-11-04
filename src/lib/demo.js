import { createSeed } from '../../shared/seed.js';
import { snapshot, createGroup, updateCard, updateRules, addContribution, amountToCents, simulatePayment, decidePayment } from '../../shared/model.js';

const key = 'jointly-wallet-demo-v2';
function read() {
  try { const saved = JSON.parse(localStorage.getItem(key)); if (saved?.schemaVersion === 2) return saved; } catch {}
  const state = createSeed();
  localStorage.setItem(key, JSON.stringify(state));
  return state;
}
export async function demoApi(path, body) {
  const state = read();
  if (path === '/app') return snapshot(state);
  if (path === '/config') return { checkoutReady: false, browserDemo: true };
  let result;
  if (path === '/groups') result = createGroup(state, 'helen', body);
  else if (/^\/groups\/[^/]+\/rules$/.test(path)) result = updateRules(state, 'helen', path.split('/')[2], body);
  else if (path.startsWith('/cards/')) result = updateCard(state, 'helen', path.split('/')[2], body);
  else if (path === '/card-payments') result = simulatePayment(state, 'helen', body);
  else if (/^\/card-payments\/[^/]+\/decision$/.test(path)) result = decidePayment(state, 'helen', path.split('/')[2], body.decision);
  else if (path === '/contributions') result = addContribution(state, 'helen', body.groupId, amountToCents(body.amount));
  else throw new Error('Stripe Checkout is available in the local app.');
  localStorage.setItem(key, JSON.stringify(state));
  return { app: snapshot(state), result };
}
