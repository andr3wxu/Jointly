import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ActivityFeed } from '@/components/ActivityFeed';
import { Avatar, Button, Field, LoadingState, Panel, ScreenHeading } from '@/components/Primitives';
import { ColorPicker } from '@/components/ColorPicker';
import { Screen } from '@/components/Screen';
import { CATEGORIES, money } from '@/lib/format';
import { colors, paletteFor } from '@/lib/theme';
import type { Group, Rules } from '@/lib/types';
import { useApp } from '@/providers/AppProvider';

type Tab = 'overview' | 'activity' | 'rules';

export default function GroupScreen() {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const { data, error, refresh, mutate, busy } = useApp();
  const [tab, setTab] = useState<Tab>(initialTab || 'overview');
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);
  if (!data) return <LoadingState error={error} retry={refresh} />;
  const group = data.groups.find(item => item.id === id);
  if (!group) return <Screen includeTopInset={false}><Panel><Text style={styles.muted}>This group is unavailable.</Text></Panel></Screen>;
  return <Screen includeTopInset={false}><ScreenHeading eyebrow="SHARED WALLET" title={group.name} text={`${group.members.length} members · Managed by ${group.ownerName}`} action={<Button title="Contribute" icon="add" onPress={() => router.push({ pathname: '/contribute', params: { groupId: group.id } })} />} />
    <View style={styles.tabs}>{(['overview', 'activity', 'rules'] as Tab[]).map(value => <Pressable key={value} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.selectedTab]}><Text style={[styles.tabText, tab === value && styles.selectedTabText]}>{value === 'rules' ? 'Spending rules' : value === 'activity' && group.pendingCount ? `Activity (${group.pendingCount})` : value[0].toUpperCase() + value.slice(1)}</Text></Pressable>)}</View>
    {tab === 'overview' ? <Overview group={group} userId={data.user.id} busy={busy} setColor={color => mutate(`/groups/${group.id}`, { color }, 'PATCH', 'Card colour updated.')} /> : null}
    {tab === 'activity' ? <Panel><ActivityFeed data={data} groupId={group.id} /></Panel> : null}
    {tab === 'rules' ? <RulesEditor group={group} busy={busy} save={rules => mutate(`/groups/${group.id}/rules`, rules, 'PATCH', 'Spending rules saved for this group.')} /> : null}
  </Screen>;
}

function Overview({ group, userId, busy, setColor }: { group: Group; userId: string; busy: boolean; setColor: (color: Group['color']) => void }) {
  const palette = paletteFor(group.color);
  return <><View style={[styles.hero, { backgroundColor: palette.soft, borderColor: palette.line }]}><Text style={styles.eyebrow}>AVAILABLE IN WALLET</Text><Text style={styles.heroAmount}>{money(group.balanceCents)}</Text><Text style={styles.muted}>Shared money for your shared plans.</Text><View style={styles.heroStats}><View><Text style={styles.statLabel}>Contributed</Text><Text style={styles.statValue}>{money(group.contributedCents)}</Text></View><View><Text style={styles.statLabel}>Spent</Text><Text style={styles.statValue}>{money(group.spentCents)}</Text></View></View><Button title="Use your group card" secondary icon="arrow-forward" onPress={() => router.push({ pathname: '/cards', params: { cardId: group.myCardId } })} /></View>
    <Panel><Text style={styles.sectionTitle}>Members & contributions</Text>{group.members.map(member => <View key={member.id} style={styles.member}><Avatar user={member} /><View style={styles.memberCopy}><Text style={styles.memberName}>{member.name}{member.id === userId ? ' (you)' : ''}</Text><Text style={styles.muted}>{member.role}</Text></View><Text style={styles.memberAmount}>{money(member.contributedCents)}</Text></View>)}</Panel>
    <Panel style={styles.rules}><Text style={styles.sectionTitle}>Card colour</Text><Text style={styles.muted}>{group.canManage ? 'Everyone in this group sees this colour on their card.' : `Only ${group.ownerName}, the group owner, can change it.`}</Text><ColorPicker value={group.color} disabled={!group.canManage || busy} onChange={color => { if (color !== group.color) setColor(color); }} /></Panel>
    <Panel><Text style={styles.sectionTitle}>Contribution balance</Text><Text style={styles.muted}>Equal target · {money(Math.round(group.contributedCents / group.members.length))} each</Text>{group.members.map((member, index) => { const target = Math.floor(group.contributedCents / group.members.length) + (index < group.contributedCents % group.members.length ? 1 : 0); const gap = member.contributedCents - target; return <View key={member.id} style={styles.balanceRow}><Text style={styles.memberName}>{member.name.split(' ')[0]}</Text><Text style={styles.balanceValue}>{gap === 0 ? 'Even' : `${money(Math.abs(gap))} ${gap > 0 ? 'above' : 'below'}`}</Text></View>; })}</Panel>
  </>;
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

const styles = StyleSheet.create({ tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 3 }, tab: { flex: 1, paddingVertical: 13, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, selectedTab: { borderBottomColor: colors.purple }, tabText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, selectedTabText: { color: colors.purple }, hero: { borderRadius: 17, borderWidth: 1, padding: 23, gap: 8 }, eyebrow: { color: '#80758f', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 }, heroAmount: { color: colors.ink, fontSize: 39, fontWeight: '900', letterSpacing: -1.2 }, heroStats: { flexDirection: 'row', gap: 42, marginVertical: 14 }, statLabel: { color: colors.muted, fontSize: 11 }, statValue: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 3 }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', marginBottom: 9 }, muted: { color: colors.muted, fontSize: 13, lineHeight: 19 }, member: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, memberCopy: { flex: 1 }, memberName: { color: colors.ink, fontSize: 13, fontWeight: '700' }, memberAmount: { color: colors.ink, fontSize: 14, fontWeight: '800' }, balanceRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, balanceValue: { color: colors.muted, fontSize: 13, fontWeight: '600' }, rules: { gap: 15 }, note: { color: colors.purple, backgroundColor: colors.lilac, padding: 13, borderRadius: 10, lineHeight: 19 }, switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, switchLabel: { color: colors.ink, fontSize: 13, fontWeight: '600', flex: 1 }, label: { color: '#6f6379', fontSize: 13, fontWeight: '600' }, categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, category: { borderRadius: 99, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 8 }, categorySelected: { backgroundColor: colors.lilac, borderColor: '#baa9d4' }, categoryText: { color: colors.muted, fontSize: 12 }, categoryTextSelected: { color: colors.purple, fontWeight: '700' }, disabled: { opacity: 0.5 } });
