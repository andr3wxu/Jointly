import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ActivityFeed } from '@/components/ActivityFeed';
import { Avatar, Button, ConfirmModal, Field, LoadingState, Panel, ScreenHeading } from '@/components/Primitives';
import { Screen } from '@/components/Screen';
import { CATEGORIES, money, todayIn } from '@/lib/format';
import { colors } from '@/lib/theme';
import type { Group, Rules, SettlementLine, SettlementMember } from '@/lib/types';
import { useApp } from '@/providers/AppProvider';

type Tab = 'overview' | 'activity' | 'rules';
const TAB_LABELS: Record<Tab, string> = { overview: 'Overview', activity: 'Activity', rules: 'Spending rules' };

export default function GroupScreen() {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const { data, error, refresh, mutate, busy } = useApp();
  const [tab, setTab] = useState<Tab>(initialTab || 'overview');
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);
  if (!data) return <LoadingState error={error} retry={refresh} />;
  const group = data.groups.find(item => item.id === id);
  if (!group) return <Screen includeTopInset={false}><Panel><Text style={styles.muted}>This group is unavailable.</Text></Panel></Screen>;
  return <Screen includeTopInset={false}><ScreenHeading eyebrow="SHARED WALLET" title={group.name} text={`${group.members.length} members · Managed by ${group.ownerName}`} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={styles.tabsContent}>{(['overview', 'activity', 'rules'] as Tab[]).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.selectedTab]}><Text style={[styles.tabText, tab === value && styles.selectedTabText]}>{value === 'activity' && group.pendingCount ? `Activity (${group.pendingCount})` : TAB_LABELS[value]}</Text></Pressable>)}</ScrollView>
    {tab === 'overview' ? <Overview group={group} userId={data.user.id} /> : null}
    {tab === 'activity' ? <GroupActivity group={group} /> : null}
    {tab === 'rules' ? <RulesEditor group={group} busy={busy} save={rules => mutate(`/groups/${group.id}/rules`, rules, 'PATCH', 'Spending rules saved for this group.')} /> : null}
  </Screen>;
}

function Overview({ group, userId }: { group: Group; userId: string }) {
  const mine = group.settlement.members.find(member => member.userId === userId);
  const [showBreakdown, setShowBreakdown] = useState(false);
  return <><View style={[styles.hero, styles.purpleHero]}><Text style={styles.eyebrow}>AVAILABLE IN WALLET</Text><Text style={styles.heroAmount}>{money(group.balanceCents)}</Text><Pressable accessibilityRole="button" accessibilityState={{ expanded: showBreakdown }} onPress={() => setShowBreakdown(!showBreakdown)} style={styles.breakdownToggle}><Text style={styles.breakdownText}>Wallet breakdown</Text><Ionicons name={showBreakdown ? 'chevron-up' : 'chevron-down'} size={15} color={colors.muted} /></Pressable>{showBreakdown ? <View style={[styles.lines, { borderTopColor: '#d9cfe5' }]}>{walletLines(group).map(([label, cents]) => <View key={label} style={styles.lineRow}><Text style={styles.muted}>{label}</Text><Text style={styles.lineValue}>{signed(cents)}</Text></View>)}</View> : null}<View style={styles.heroActions}><Button title="Use your card" icon="arrow-forward" onPress={() => router.push({ pathname: '/cards', params: { cardId: group.myCardId } })} /><Button title="Contribute" secondary icon="add" onPress={() => router.push({ pathname: '/contribute', params: { groupId: group.id } })} /></View></View>
    {mine ? <BalanceCard group={group} mine={mine} userId={userId} /> : null}
    <Panel><Text style={styles.sectionTitle}>Members & balances</Text>{group.members.map(member => <MemberBalance key={member.id} member={member} position={group.settlement.members.find(item => item.userId === member.id)} you={member.id === userId} />)}</Panel>
  </>;
}

const first = (name?: string | null) => name?.split(' ')[0] || '';
// A signed balance: + paid in more than your share, − less. Avoids "owed", which reads as Jointly owing you.
const signed = (cents: number) => cents > 0 ? `+${money(cents)}` : cents < 0 ? `−${money(-cents)}` : money(0);

// The wallet balance as a sum: what came in, what the cards spent, what Settle up returned.
const walletLines = (group: Group): [string, number][] => [
  ['Total contributed', group.contributedCents],
  ['Total spent', -group.spentCents],
  ...(group.paidOutCents ? [['Paid back', -group.paidOutCents] as [string, number]] : []),
];
// How a member's balance adds up. Cash expenses never touch the wallet, so they get their own line.
const balanceLines = (member: SettlementMember, you = true): [string, number][] => [
  ['Contributed', member.contributedCents],
  [`Spent (${you ? 'your' : 'their'} share)`, -member.spentCents],
  ...(member.manualCents ? [['Paid outside the card', member.manualCents] as [string, number]] : []),
  ...(member.paidBackCents ? [[`Paid back to ${you ? 'you' : 'them'}`, -member.paidBackCents] as [string, number]] : []),
  ...(member.directCents ? [['Settled directly', member.directCents] as [string, number]] : []),
];

function MemberBalance({ member, position, you }: { member: Group['members'][number]; position?: SettlementMember; you: boolean }) {
  const [open, setOpen] = useState(false);
  const cents = position?.outstandingCents || 0;
  return <View style={styles.memberBlock}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={[styles.member, styles.memberToggle]}><Avatar user={member} /><View style={styles.memberCopy}><Text style={styles.memberName}>{member.name}{you ? ' (you)' : ''}</Text><Text style={styles.muted}>{member.role}</Text></View><Text style={[styles.memberAmount, cents > 0 && styles.positive]}>{signed(cents)}</Text><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={colors.muted} /></Pressable>
    {open && position ? <View style={styles.memberLines}>{balanceLines(position, you).map(([label, value]) => <View key={label} style={styles.lineRow}><Text style={styles.muted}>{label}</Text><Text style={styles.lineValue}>{signed(value)}</Text></View>)}</View> : null}</View>;
}

// Your balance, with the ways to bring it to $0.00: close out a positive balance from the wallet,
// top up a negative one, or settle the rest directly with the people involved.
function BalanceCard({ group, mine, userId }: { group: Group; mine: SettlementMember; userId: string }) {
  const { mutate, busy } = useApp();
  const [confirming, setConfirming] = useState(false);
  const plan = group.settlement;
  const cents = mine.outstandingCents;
  const closeOut = plan.payouts.find(line => line.toUserId === userId);
  const owing = plan.transfers.filter(line => line.fromUserId === userId);
  const owedBy = plan.transfers.filter(line => line.toUserId === userId);
  const record = (line: SettlementLine, message: string) => mutate(`/groups/${group.id}/settlements`, { fromUserId: line.fromUserId, toUserId: line.toUserId, amountCents: line.amountCents }, 'POST', message);
  const directLines = owing.length ? owing : owedBy;
  return <Panel><Text style={styles.sectionTitle}>Your balance</Text><Text style={[styles.position, cents > 0 && styles.positive]}>{signed(cents)}</Text>
    <View style={styles.lines}>{balanceLines(mine).map(([label, value]) => <View key={label} style={styles.lineRow}><Text style={styles.muted}>{label}</Text><Text style={styles.lineValue}>{signed(value)}</Text></View>)}</View>
    {cents < 0 ? <View style={styles.settleGroup}><Button disabled={busy} title={`Top up ${money(-cents)} to settle`} icon="add" onPress={() => router.push({ pathname: '/contribute', params: { groupId: group.id, settle: String(-cents) } })} /></View> : null}
    {cents > 0 && closeOut ? <View style={styles.settleGroup}><Button disabled={busy} title={`Close out ${money(closeOut.amountCents)}`} icon="arrow-undo" onPress={() => setConfirming(true)} /></View> : null}
    {closeOut ? <ConfirmModal visible={confirming} title="Close out your balance" confirmTitle={`Refund ${money(closeOut.amountCents)}`} busy={busy} onCancel={() => setConfirming(false)} onConfirm={async () => { if (await record(closeOut, `Closed out ${money(closeOut.amountCents)}.`)) setConfirming(false); }}>
      <Text style={styles.muted}>The {group.name} wallet refunds your share of what’s left in it.</Text>
      <View style={styles.lines}>
        <View style={styles.lineRow}><Text style={styles.muted}>Your balance</Text><Text style={styles.lineValue}>{signed(cents)}</Text></View>
        <View style={styles.lineRow}><Text style={styles.muted}>Refunded from the wallet</Text><Text style={styles.lineValue}>−{money(closeOut.amountCents)}</Text></View>
        <View style={[styles.lineRow, styles.totalRow]}><Text style={styles.lineValue}>{cents - closeOut.amountCents ? 'Still owed to you directly' : 'Balance after'}</Text><Text style={styles.lineValue}>{signed(cents - closeOut.amountCents)}</Text></View>
      </View>
      <Text style={styles.fine}>In this demo, no money moves. The refund is recorded in Activity.</Text>
    </ConfirmModal> : null}
    {directLines.length ? <View style={styles.direct}><Text style={styles.label}>{owing.length ? 'Or pay people directly' : closeOut ? 'The rest is owed to you directly' : 'Owed to you directly'}</Text>
      {directLines.map(line => <View key={`${line.fromUserId}-${line.toUserId}`} style={styles.line}><Text style={styles.lineText}>{owing.length ? <>You owe <Text style={styles.bold}>{first(line.toName)}</Text></> : <><Text style={styles.bold}>{first(line.fromName)}</Text> owes you</>} <Text style={styles.bold}>{money(line.amountCents)}</Text></Text>
        <View style={styles.lineButtons}><Button small secondary disabled={busy} title={owing.length ? 'Mark as paid directly' : 'Mark as paid'} onPress={() => record(line, owing.length ? `Marked ${money(line.amountCents)} to ${first(line.toName)} as paid.` : `Marked ${money(line.amountCents)} from ${first(line.fromName)} as paid.`)} /></View></View>)}</View> : null}
  </Panel>;
}

function GroupActivity({ group }: { group: Group }) {
  const { data } = useApp();
  const [adding, setAdding] = useState(false);
  if (!data) return null;
  return <Panel><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Activity</Text><Pressable accessibilityRole="button" onPress={() => setAdding(!adding)}><Text style={styles.link}>{adding ? 'Close' : '+ Add expense'}</Text></Pressable></View>
    {adding ? <ManualExpenseForm group={group} onDone={() => setAdding(false)} /> : null}
    <ActivityFeed data={data} groupId={group.id} />
  </Panel>;
}

function ManualExpenseForm({ group, onDone }: { group: Group; onDone: () => void }) {
  const { mutate, busy } = useApp();
  const allowed = group.rules.allowedCategories;
  const [merchant, setMerchant] = useState(''); const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(allowed[0] || ''); const [date, setDate] = useState(todayIn(group.timezone)); const [note, setNote] = useState('');
  const [splitWith, setSplitWith] = useState(group.members.map(member => member.id));
  async function submit() {
    const result = await mutate<{ status: string }>(`/groups/${group.id}/manual-expenses`, { merchant, amount, category, date, note, splitWith }, 'POST', value => value.status === 'requires_approval' ? `Sent to ${group.ownerName} for approval.` : 'Expense added. The wallet balance is unchanged.');
    if (result) onDone();
  }
  if (!allowed.length) return <Text style={styles.note}>{group.name} doesn’t allow any spending categories right now.</Text>;
  return <View style={styles.expenseForm}><Text style={styles.muted}>For something you paid outside your {group.name} card, like cash or a personal card. It’s recorded for the group and doesn’t change the wallet balance.</Text>
    <Field label="Merchant" value={merchant} onChangeText={setMerchant} placeholder="e.g. Taxi from the station" maxLength={80} />
    <Field label="Amount (USD)" value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" />
    <Text style={styles.label}>Category</Text><View style={styles.categories}>{allowed.map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: category === value }} onPress={() => setCategory(value)} style={[styles.category, category === value && styles.categorySelected]}><Text style={[styles.categoryText, category === value && styles.categoryTextSelected]}>{value}</Text></Pressable>)}</View>
    <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} keyboardType="numbers-and-punctuation" autoCorrect={false} />
    <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="What was it for?" maxLength={200} />
    <Text style={styles.label}>Split with</Text><View style={styles.categories}>{group.members.map(member => { const selected = splitWith.includes(member.id); return <Pressable key={member.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => setSplitWith(selected ? splitWith.filter(value => value !== member.id) : [...splitWith, member.id])} style={[styles.category, selected && styles.categorySelected]}><Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{member.name.split(' ')[0]}</Text></Pressable>; })}</View>
    {group.rules.approvalThresholdCents !== null ? <Text style={styles.muted}>Expenses of {money(group.rules.approvalThresholdCents)} or more need {group.ownerName}’s approval.</Text> : null}
    <Button title={busy ? 'Saving…' : 'Add expense'} icon="checkmark" disabled={busy || !merchant.trim() || !amount || !splitWith.length} onPress={submit} />
  </View>;
}

function RulesEditor({ group, busy, save }: { group: Group; busy: boolean; save: (rules: Rules) => void }) {
  const [transaction, setTransaction] = useState(String(group.rules.transactionLimitCents / 100));
  const [memberDaily, setMemberDaily] = useState(String(group.rules.dailyMemberLimitCents / 100));
  const [walletDaily, setWalletDaily] = useState(String(group.rules.dailyWalletLimitCents / 100));
  const [approvals, setApprovals] = useState(group.rules.approvalThresholdCents !== null);
  const [threshold, setThreshold] = useState(String((group.rules.approvalThresholdCents ?? 25000) / 100));
  const [categories, setCategories] = useState([...group.rules.allowedCategories]);
  const disabled = !group.canManage || busy;
  function submit() { save({ transactionLimitCents: Math.round(Number(transaction) * 100), dailyMemberLimitCents: Math.round(Number(memberDaily) * 100), dailyWalletLimitCents: Math.round(Number(walletDaily) * 100), approvalThresholdCents: approvals ? Math.round(Number(threshold) * 100) : null, allowedCategories: categories }); }
  return <Panel style={styles.rules}><Text style={styles.sectionTitle}>A wallet everyone can trust</Text><Text style={styles.muted}>These rules apply to every member’s card in {group.name}.</Text>{!group.canManage ? <Text style={styles.note}>Only {group.ownerName}, the group owner, can edit these rules.</Text> : null}
    <Field editable={!disabled} label="Maximum per payment" value={transaction} onChangeText={setTransaction} keyboardType="decimal-pad" /><Field editable={!disabled} label="Daily limit per member" value={memberDaily} onChangeText={setMemberDaily} keyboardType="decimal-pad" /><Field editable={!disabled} label="Daily limit for the wallet" value={walletDaily} onChangeText={setWalletDaily} keyboardType="decimal-pad" />
    <View style={styles.switchRow}><Text style={styles.switchLabel}>Require approval for larger payments</Text><Switch disabled={disabled} value={approvals} onValueChange={setApprovals} trackColor={{ true: colors.purple }} /></View>{approvals ? <Field editable={!disabled} label="Require approval at or above" value={threshold} onChangeText={setThreshold} keyboardType="decimal-pad" /> : null}
    <Text style={styles.label}>Allowed categories</Text><View style={styles.categories}>{CATEGORIES.map(category => { const selected = categories.includes(category); return <Pressable disabled={disabled} key={category} onPress={() => setCategories(selected ? categories.filter(value => value !== category) : [...categories, category])} style={[styles.category, selected && styles.categorySelected, disabled && styles.disabled]}><Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{category}</Text></Pressable>; })}</View>
    {group.canManage ? <Button disabled={busy} title={busy ? 'Saving…' : 'Save spending rules'} icon="checkmark" onPress={submit} /> : null}
  </Panel>;
}

const styles = StyleSheet.create({ totalRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, marginTop: 4, paddingTop: 8 }, direct: { gap: 4, marginTop: 14 }, memberToggle: { borderBottomWidth: 0 }, memberBlock: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, memberLines: { paddingLeft: 47, paddingBottom: 10 }, purpleHero: { backgroundColor: '#eee8f8', borderColor: '#e1d9ef' }, heroActions: { gap: 10, marginTop: 6 }, lines: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 8, marginVertical: 6 }, lineRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }, lineValue: { color: colors.ink, fontSize: 13, fontWeight: '600' }, breakdownToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 8 }, breakdownText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, tabsContent: { gap: 22, paddingRight: 8 }, position: { color: colors.ink, fontSize: 22, fontWeight: '800', marginBottom: 6 }, positive: { color: colors.success }, fine: { color: colors.muted, fontSize: 12, lineHeight: 18 }, settleGroup: { gap: 8, marginTop: 12 }, link: { color: colors.purple, fontSize: 13, fontWeight: '700' }, line: { gap: 9, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, lineText: { color: colors.ink, fontSize: 14, lineHeight: 20 }, bold: { fontWeight: '800' }, lineButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }, expenseForm: { gap: 14, backgroundColor: '#faf8fc', borderRadius: 12, padding: 14, marginBottom: 10 }, tabs: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 3 }, tab: { paddingVertical: 13, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, selectedTab: { borderBottomColor: colors.purple }, tabText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, selectedTabText: { color: colors.purple }, hero: { borderRadius: 17, borderWidth: 1, padding: 23, gap: 8 }, eyebrow: { color: '#80758f', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 }, heroAmount: { color: colors.ink, fontSize: 39, fontWeight: '900', letterSpacing: -1.2 }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', marginBottom: 9 }, muted: { color: colors.muted, fontSize: 13, lineHeight: 19 }, member: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, memberCopy: { flex: 1 }, memberName: { color: colors.ink, fontSize: 13, fontWeight: '700' }, memberAmount: { color: colors.ink, fontSize: 14, fontWeight: '800' }, balanceRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, balanceValue: { color: colors.muted, fontSize: 13, fontWeight: '600' }, rules: { gap: 15 }, note: { color: colors.purple, backgroundColor: colors.lilac, padding: 13, borderRadius: 10, lineHeight: 19 }, switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, switchLabel: { color: colors.ink, fontSize: 13, fontWeight: '600', flex: 1 }, label: { color: '#6f6379', fontSize: 13, fontWeight: '600' }, categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, category: { borderRadius: 99, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 8 }, categorySelected: { backgroundColor: colors.lilac, borderColor: '#baa9d4' }, categoryText: { color: colors.muted, fontSize: 12 }, categoryTextSelected: { color: colors.purple, fontWeight: '700' }, disabled: { opacity: 0.5 } });
