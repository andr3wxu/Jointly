import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dataDirectory = path.resolve(process.cwd(), 'data');
const dataFile = path.join(dataDirectory, 'jointly.json');

const seed = {
  group: { id: 'japan-2027', name: 'Japan 2027', currency: 'usd', approvalThreshold: 2 },
  members: [
    { id: 'helen', name: 'Helen Yin', initial: 'H', tone: 'peach', role: 'Owner', contributed: 1200 },
    { id: 'jessica', name: 'Jessica Xu', initial: 'J', tone: 'lilac', role: 'Member', contributed: 900 },
    { id: 'aayush', name: 'Aayush Patel', initial: 'A', tone: 'mint', role: 'Member', contributed: 950 },
    { id: 'andrew', name: 'Andrew Xu', initial: 'A', tone: 'gold', role: 'Member', contributed: 700 },
    { id: 'aurora', name: 'Aurora Shi', initial: 'A', tone: 'rose', role: 'Member', contributed: 750 }
  ],
  expenses: [
    { id: 'expense-sushi', merchant: 'Dinner at Sushi Saito', amount: 240, category: 'Meals', paidBy: 'pool', createdAt: 'Today · 18:40' },
    { id: 'expense-rail', merchant: 'Bullet train to Kyoto', amount: 180, category: 'Transit', paidBy: 'pool', createdAt: 'Today · 14:15' },
    { id: 'expense-breakfast', merchant: 'Hotel breakfast', amount: 65, category: 'Meals', paidBy: 'pool', createdAt: 'Yesterday · 09:30' },
    { id: 'expense-lounge', merchant: 'Airport lounge', amount: 85, category: 'Travel', paidBy: 'pool', createdAt: 'Yesterday · 07:45' }
  ],
  requests: [
    { id: 'request-rail', merchant: 'Kyoto day-trip tickets', amount: 420, category: 'Transit', requestedBy: 'aayush', status: 'pending', approvals: ['helen'], createdAt: 'Today' },
    { id: 'request-hotel', merchant: 'Osaka hotel deposit', amount: 680, category: 'Lodging', requestedBy: 'aurora', status: 'approved', approvals: ['helen', 'jessica'], createdAt: 'Yesterday' }
  ],
  processedStripeSessions: []
};

function cloneSeed() { return structuredClone(seed); }

export async function loadStore() {
  try { return JSON.parse(await readFile(dataFile, 'utf8')); }
  catch { const data = cloneSeed(); await saveStore(data); return data; }
}

export async function saveStore(data) {
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(dataFile, JSON.stringify(data, null, 2));
}

export function snapshot(data) {
  const totalContributed = data.members.reduce((total, member) => total + member.contributed, 0);
  const totalSpent = data.expenses.reduce((total, expense) => total + expense.amount, 0);
  const poolBalance = totalContributed - totalSpent;
  const perMemberTarget = totalContributed / data.members.length;
  const memberById = Object.fromEntries(data.members.map(member => [member.id, member]));
  const transactions = [
    ...data.expenses.map(expense => ({ id: expense.id, kind: 'expense', merchant: expense.merchant, amount: expense.amount, category: expense.category, actor: 'Group pool', time: expense.createdAt })),
    ...data.members.filter(member => member.contributed > 0).map(member => ({ id: `contribution-${member.id}`, kind: 'contribution', merchant: `${member.name} added funds`, amount: member.contributed, category: 'Contribution', actor: member.name, time: 'Trip setup' }))
  ].sort((left, right) => left.kind === 'expense' ? -1 : right.kind === 'expense' ? 1 : 0);
  return {
    group: { ...data.group, poolBalance, totalContributed, totalSpent, perMemberTarget },
    members: data.members.map(member => ({ ...member, contributionGap: member.contributed - perMemberTarget })),
    expenses: data.expenses,
    requests: data.requests.map(request => ({ ...request, requester: memberById[request.requestedBy]?.name ?? 'Member', approvalCount: request.approvals.length })),
    transactions
  };
}
