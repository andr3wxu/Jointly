import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dataDirectory = path.resolve(process.cwd(), 'data');
const dataFile = path.join(dataDirectory, 'jointly.json');
const people = [
  ['helen', 'Helen Yin', 'H', 'peach', 'Owner', 1200, '2941'],
  ['jessica', 'Jessica Xu', 'J', 'lilac', 'Member', 900, '1186'],
  ['aayush', 'Aayush Patel', 'A', 'mint', 'Member', 950, '6702'],
  ['andrew', 'Andrew Xu', 'A', 'gold', 'Member', 700, '4039'],
  ['aurora', 'Aurora Shi', 'A', 'rose', 'Member', 750, '8224']
];
const seed = {
  group: { id: 'japan-2027', name: 'Japan 2027', currency: 'usd', approvalAmount: 250 },
  members: people.map(([id, name, initial, tone, role, contributed]) => ({ id, name, initial, tone, role, contributed })),
  cards: people.map(([memberId, , , , , , last4]) => ({ id: `card-${memberId}`, memberId, last4, status: 'active', perTransactionLimit: 1000, dailyLimit: 1500, allowedCategories: ['Meals', 'Transit', 'Lodging', 'Activities', 'Other'] })),
  cardPayments: [
    { id: 'pay-sushi', memberId: 'helen', merchant: 'Dinner at Sushi Saito', amount: 240, category: 'Meals', status: 'captured', createdAt: 'Today · 18:40' },
    { id: 'pay-rail', memberId: 'aayush', merchant: 'Bullet train to Kyoto', amount: 180, category: 'Transit', status: 'captured', createdAt: 'Today · 14:15' },
    { id: 'pay-breakfast', memberId: 'aurora', merchant: 'Hotel breakfast', amount: 65, category: 'Meals', status: 'captured', createdAt: 'Yesterday · 09:30' },
    { id: 'pay-lounge', memberId: 'andrew', merchant: 'Airport lounge', amount: 85, category: 'Activities', status: 'captured', createdAt: 'Yesterday · 07:45' },
    { id: 'pay-deposit', memberId: 'aurora', merchant: 'Osaka hotel deposit', amount: 680, category: 'Lodging', status: 'requires_approval', approvals: ['helen'], createdAt: 'Today' }
  ],
  processedStripeSessions: []
};

const clone = () => structuredClone(seed);
export async function saveStore(data) { await mkdir(dataDirectory, { recursive: true }); await writeFile(dataFile, JSON.stringify(data, null, 2)); }
function migrate(data) {
  if (!data.cards) data.cards = clone().cards;
  if (!data.cardPayments) {
    const assignments = ['helen', 'aayush', 'aurora', 'andrew'];
    data.cardPayments = (data.expenses || []).map((expense, index) => ({ id: `migrated-${expense.id}`, memberId: assignments[index % assignments.length], merchant: expense.merchant, amount: expense.amount, category: expense.category, status: 'captured', createdAt: expense.createdAt }));
  }
  data.processedStripeSessions ||= [];
  data.group.approvalAmount ||= 250;
  return data;
}
export async function loadStore() { try { return migrate(JSON.parse(await readFile(dataFile, 'utf8'))); } catch { const data = clone(); await saveStore(data); return data; } }

export function snapshot(data) {
  const memberById = Object.fromEntries(data.members.map(member => [member.id, member]));
  const cardByMember = Object.fromEntries(data.cards.map(card => [card.memberId, card]));
  const totalContributed = data.members.reduce((total, member) => total + member.contributed, 0);
  const captured = data.cardPayments.filter(payment => payment.status === 'captured');
  const totalSpent = captured.reduce((total, payment) => total + payment.amount, 0);
  const poolBalance = totalContributed - totalSpent;
  const perMemberTarget = totalContributed / data.members.length;
  const cards = data.cards.map(card => {
    const spentToday = captured.filter(payment => payment.memberId === card.memberId && payment.createdAt.startsWith('Today')).reduce((total, payment) => total + payment.amount, 0);
    return { ...card, owner: memberById[card.memberId]?.name, ownerInitial: memberById[card.memberId]?.initial, ownerTone: memberById[card.memberId]?.tone, spentToday, availableToday: Math.max(0, card.dailyLimit - spentToday) };
  });
  const payments = data.cardPayments.map(payment => ({ ...payment, member: memberById[payment.memberId]?.name, cardLast4: cardByMember[payment.memberId]?.last4 }));
  const transactions = [
    ...payments,
    ...data.members.map(member => ({ id: `contribution-${member.id}`, kind: 'contribution', member: member.name, merchant: `${member.name} added funds`, amount: member.contributed, category: 'Contribution', status: 'captured', createdAt: 'Trip setup' }))
  ];
  return { group: { ...data.group, poolBalance, totalContributed, totalSpent, perMemberTarget }, members: data.members.map(member => ({ ...member, contributionGap: member.contributed - perMemberTarget })), cards, payments, transactions };
}
