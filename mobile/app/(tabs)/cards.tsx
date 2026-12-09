import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActivityFeed } from '@/components/ActivityFeed';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { CardFace } from '@/components/CardFace';
import { ColorPicker } from '@/components/ColorPicker';
import { Button, ConfirmModal, Field, LoadingState, Panel, ScreenHeading, Status } from '@/components/Primitives';
import { Screen } from '@/components/Screen';
import { CATEGORIES, money } from '@/lib/format';
import { colors, groupColors, paletteFor, type GroupColor } from '@/lib/theme';
import type { Payment } from '@/lib/types';
import { useApp } from '@/providers/AppProvider';

export default function CardsScreen() {
  const params = useLocalSearchParams<{ cardId?: string }>();
  const { data, error, refresh, mutate, busy } = useApp();
  const [cardId, setCardId] = useState(params.cardId || '');
  const [merchant, setMerchant] = useState(''); const [amount, setAmount] = useState(''); const [category, setCategory] = useState('Meals');
  const [outcome, setOutcome] = useState<Payment | null>(null);
  const [splitWith, setSplitWith] = useState<string[] | null>(null); // null means everyone in the group
  const [newColor, setNewColor] = useState<GroupColor | null>(null); // a colour waiting for the owner to confirm
  const card = data?.cards.find(item => item.id === cardId) || data?.cards.find(item => item.isDefault) || data?.cards[0];
  useEffect(() => { if (card && card.id !== cardId) setCardId(card.id); }, [card, cardId]);
  if (!data) return <LoadingState error={error} retry={refresh} />;
  if (!card) return <Screen><ScreenHeading title="Your cards" /><Panel><Text style={styles.muted}>Create a group to get your first simulated card.</Text></Panel></Screen>;
  const selectedCard = card;
  const group = data.groups.find(item => item.id === card.groupId)!;
  async function pay() {
    const result = await mutate<Payment>('/card-payments', { cardId: selectedCard.id, merchant, amount, category, ...(splitWith ? { splitWith } : {}) }, 'POST', value => value.status === 'captured' ? 'Payment completed.' : value.status === 'requires_approval' ? 'Sent to the group owner for approval.' : value.reason || 'Payment declined.');
    if (result) { setOutcome(result); if (result.status !== 'declined') { setMerchant(''); setAmount(''); setSplitWith(null); } }
  }
  return <Screen><ScreenHeading eyebrow="PERSONAL PORTFOLIO" title="Your cards" text="Your own card for every shared wallet." />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.choices}>{data.cards.map(item => <Pressable key={item.id} onPress={() => { setCardId(item.id); setOutcome(null); setSplitWith(null); }} style={[styles.choice, item.id === card.id && styles.choiceSelected]}><LinearGradient colors={paletteFor(item.color).gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.mini}><Ionicons name={item.kind === 'trip' ? 'airplane-outline' : item.kind === 'home' ? 'home-outline' : 'people-outline'} size={14} color="#ffffffe6" /></LinearGradient><View><Text style={styles.choiceName}>{item.groupName}</Text><Text style={styles.choiceMeta}>•••• {item.last4} · {item.status === 'active' ? 'Active' : 'Inactive'}</Text></View></Pressable>)}</ScrollView>
    <CardFace card={card} /><View style={styles.controls}><Status status={card.status} /><Pressable disabled={busy} onPress={() => mutate(`/cards/${card.id}`, { status: card.status === 'active' ? 'inactive' : 'active' }, 'PATCH', 'Card updated.')}><Text style={styles.link}>{card.status === 'active' ? 'Deactivate card' : 'Activate card'}</Text></Pressable></View>
    <Button secondary title={card.isDefault ? 'Your default card' : 'Set as default card'} disabled={busy || card.isDefault || card.status === 'inactive'} icon={card.isDefault ? 'checkmark' : 'star-outline'} onPress={() => mutate(`/cards/${card.id}`, { makeDefault: true }, 'PATCH', 'Default card updated.')} />
    <Panel><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Connected wallet</Text><Pressable onPress={() => router.push(`/groups/${group.id}`)}><Text style={styles.link}>View group ›</Text></Pressable></View><Text style={styles.muted}>{group.name} · Shared by {group.members.length}</Text><Text style={styles.wallet}>{money(card.balanceCents)}</Text><View style={styles.metrics}><View><Text style={styles.metricLabel}>Daily allowance left</Text><Text style={styles.metricValue}>{money(card.availableTodayCents)}</Text></View><View><Text style={styles.metricLabel}>Per-payment limit</Text><Text style={styles.metricValue}>{money(group.rules.transactionLimitCents)}</Text></View></View></Panel>
    <Panel style={styles.form}><Text style={styles.sectionTitle}>Try a payment</Text><Text style={styles.muted}>Completed payments draw from {group.name}.</Text><Field label="Merchant" value={merchant} onChangeText={setMerchant} placeholder="e.g. Tokyo Coffee" maxLength={80} /><Field label="Amount (USD)" value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" />
      <Text style={styles.label}>Category</Text><View style={styles.categories}>{CATEGORIES.map(value => <Pressable key={value} onPress={() => setCategory(value)} style={[styles.category, category === value && styles.categorySelected]}><Text style={[styles.categoryText, category === value && styles.categoryTextSelected]}>{value}</Text></Pressable>)}</View>
      <Text style={styles.label}>Split with · {splitWith ? `${splitWith.length} of ${group.members.length} people` : `Everyone in ${group.name}`}</Text><View style={styles.categories}>{group.members.map(member => { const selected = !splitWith || splitWith.includes(member.id); return <Pressable key={member.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} disabled={selected && splitWith?.length === 1} onPress={() => { const next = selected ? (splitWith || group.members.map(item => item.id)).filter(value => value !== member.id) : [...(splitWith || []), member.id]; setSplitWith(next.length === group.members.length ? null : next); }} style={[styles.category, selected && styles.categorySelected]}><Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{member.name.split(' ')[0]}</Text></Pressable>; })}</View>
      <Button title={busy ? 'Processing…' : card.status !== 'active' ? 'Activate your card to pay' : 'Simulate payment'} disabled={busy || !merchant.trim() || !amount || card.status !== 'active'} icon="arrow-forward" onPress={pay} />
      {outcome ? <View style={styles.outcome}><Status status={outcome.status} /><Text style={styles.muted}>{outcome.status === 'captured' ? `${money(outcome.amountCents)} paid to ${outcome.merchant}.` : outcome.status === 'requires_approval' ? 'No money has left the wallet yet.' : outcome.reason}</Text></View> : null}
    </Panel>
    <Panel><Text style={styles.sectionTitle}>Your activity · {group.name}</Text><ActivityFeed data={data} groupId={group.id} userId={data.user.id} limit={5} /></Panel>
    <Panel style={styles.form}><Text style={styles.sectionTitle}>Card colour</Text><Text style={styles.muted}>{group.canManage ? `Everyone in ${group.name} sees this colour on their card.` : `Only ${group.ownerName}, the group owner, can change it.`}</Text><ColorPicker value={group.color} disabled={!group.canManage || busy} onChange={color => { if (color !== group.color) setNewColor(color); }} /></Panel>
    <ConfirmModal visible={Boolean(newColor)} title="Change card colour?" confirmTitle={newColor ? `Change to ${groupColors[newColor].label.toLowerCase()}` : 'Change colour'} busy={busy} onCancel={() => setNewColor(null)} onConfirm={async () => { if (newColor && await mutate(`/groups/${group.id}`, { color: newColor }, 'PATCH', 'Card colour updated.')) setNewColor(null); }}>
      <Text style={styles.muted}>Every member of {group.name} will see their card in the new colour.</Text>
      {newColor ? <View style={styles.preview}><CardFace card={{ ...card, color: newColor }} /></View> : null}
    </ConfirmModal>
  </Screen>;
}

const styles = StyleSheet.create({ preview: { marginTop: 8 }, choices: { gap: 10 }, choice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderColor: colors.line, borderWidth: 1, borderRadius: 12, padding: 12 }, choiceSelected: { borderColor: colors.purple, backgroundColor: '#faf8fd' }, mini: { width: 33, height: 24, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, choiceName: { color: colors.ink, fontSize: 13, fontWeight: '700' }, choiceMeta: { color: colors.muted, fontSize: 11, marginTop: 3 }, controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, link: { color: colors.purple, fontSize: 13, fontWeight: '700' }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' }, muted: { color: colors.muted, fontSize: 13, lineHeight: 19 }, wallet: { color: colors.ink, fontSize: 31, fontWeight: '900', marginVertical: 14 }, metrics: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 14, gap: 28 }, metricLabel: { color: colors.muted, fontSize: 11 }, metricValue: { color: colors.ink, fontSize: 14, fontWeight: '800', marginTop: 3 }, form: { gap: 15 }, label: { color: '#6f6379', fontSize: 13, fontWeight: '600' }, categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, category: { borderRadius: 99, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 8 }, categorySelected: { backgroundColor: colors.lilac, borderColor: '#baa9d4' }, categoryText: { color: colors.muted, fontSize: 12 }, categoryTextSelected: { color: colors.purple, fontWeight: '700' }, outcome: { gap: 8, backgroundColor: '#faf8fc', borderRadius: 10, padding: 13 } });
