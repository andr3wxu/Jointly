import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar, Button, Field, LoadingState, Panel, ScreenHeading } from '@/components/Primitives';
import { Screen } from '@/components/Screen';
import { request } from '@/lib/api';
import { money } from '@/lib/format';
import { colors } from '@/lib/theme';
import { useApp } from '@/providers/AppProvider';

export default function ContributeScreen() {
  const params = useLocalSearchParams<{ groupId?: string; settle?: string }>();
  const { data, config, error, refresh, mutate, busy } = useApp();
  // Topping up to settle arrives with the group and the exact amount you owe locked.
  const settleCents = /^\d+$/.test(params.settle || '') ? Number(params.settle) : 0;
  const settling = settleCents > 0;
  const [groupId, setGroupId] = useState(params.groupId || '');
  const [amount, setAmount] = useState(settleCents ? (settleCents / 100).toFixed(2) : '');
  const [opening, setOpening] = useState(false);
  if (!data) return <LoadingState error={error} retry={refresh} />;
  const group = data.groups.find(item => item.id === groupId) || data.groups[0];
  async function checkout() {
    setOpening(true);
    try {
      const response = await request<{ url: string }>('/stripe/contribution-checkout', { groupId: group.id, amount, returnTo: 'mobile' });
      const result = await WebBrowser.openAuthSessionAsync(response.url, Linking.createURL('/checkout-result'));
      if (result.type === 'success') router.replace(result.url as never);
    } finally { setOpening(false); }
  }
  async function demoContribution() { const result = await mutate('/contributions', { groupId: group.id, amount }, 'POST', settling ? 'You’re settled up. Your balance is $0.00.' : 'Your demo contribution was added.'); if (result) router.replace({ pathname: '/groups/[id]', params: { id: group.id } }); }
  return <Screen includeTopInset={false}><ScreenHeading eyebrow="MAKE ROOM FOR THE PLAN" title="Contribute to a wallet" text="Choose a group. Your contribution is always made as you." />
    <Panel style={styles.form}>{settling ? <View style={styles.settleNote}><Ionicons name="swap-horizontal" size={17} color={colors.purple} /><Text style={styles.settleText}>Settling up. This adds {money(settleCents)} to the {group.name} wallet and brings your balance to $0.00.</Text></View> : null}<Text style={styles.label}>Group wallet</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groups}>{(settling ? [group] : data.groups).map(item => <Pressable key={item.id} disabled={Boolean(settling)} onPress={() => setGroupId(item.id)} style={[styles.group, group.id === item.id && styles.groupSelected]}><Text style={[styles.groupText, group.id === item.id && styles.groupTextSelected]}>{item.name}</Text></Pressable>)}</ScrollView>
      <View style={styles.contributor}><Avatar user={data.user} /><View style={{ flex: 1 }}><Text style={styles.caption}>Contributing as</Text><Text style={styles.name}>{data.user.name} (you)</Text></View></View>
      <Field label="Contribution amount (USD)" value={amount} editable={!settling} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" />
      {settling ? null : <View style={styles.amounts}>{[25, 50, 100, 200].map(value => <Pressable key={value} onPress={() => setAmount(String(value))} style={[styles.amountButton, Number(amount) === value && styles.amountSelected]}><Text style={[styles.amountText, Number(amount) === value && styles.amountTextSelected]}>${value}</Text></Pressable>)}</View>}
      <Button title={opening ? 'Opening Checkout…' : 'Continue to Stripe test Checkout'} disabled={busy || opening || !amount || !config.checkoutReady} icon="arrow-forward" onPress={checkout} />
      <Text style={styles.help}>{config.checkoutReady ? 'Your wallet is credited after Stripe confirms payment.' : 'Configure Stripe on the API to enable test Checkout.'}</Text>
      <View style={styles.divider}><View style={styles.line} /><Text style={styles.caption}>or explore without Checkout</Text><View style={styles.line} /></View><Button secondary title="Add demo contribution" disabled={busy || !amount} icon="add" onPress={demoContribution} />
    </Panel>
    <View style={[styles.hero, { backgroundColor: '#eee8f8' }]}><Text style={styles.caption}>AVAILABLE IN WALLET</Text><Text style={styles.wallet}>{money(group.balanceCents)}</Text><Text style={styles.name}>{group.name}</Text><Text style={styles.help}>Shared by {group.members.length} members.</Text></View>
  </Screen>;
}

const styles = StyleSheet.create({ form: { gap: 16 }, settleNote: { flexDirection: 'row', gap: 10, backgroundColor: colors.lilac, borderRadius: 11, padding: 13 }, settleText: { flex: 1, color: colors.ink, fontSize: 13, lineHeight: 19 }, label: { color: '#6f6379', fontSize: 13, fontWeight: '600' }, groups: { gap: 8 }, group: { borderRadius: 99, paddingHorizontal: 13, paddingVertical: 9, borderWidth: 1, borderColor: colors.line }, groupSelected: { backgroundColor: colors.purple, borderColor: colors.purple }, groupText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, groupTextSelected: { color: '#fff' }, contributor: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#faf8fc', borderRadius: 11, padding: 13 }, caption: { color: colors.muted, fontSize: 11 }, name: { color: colors.ink, fontSize: 14, fontWeight: '700' }, amounts: { flexDirection: 'row', gap: 8 }, amountButton: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.line }, amountSelected: { backgroundColor: colors.lilac, borderColor: '#baa9d4' }, amountText: { color: colors.muted, fontWeight: '700' }, amountTextSelected: { color: colors.purple }, help: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' }, divider: { flexDirection: 'row', alignItems: 'center', gap: 10 }, line: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, flex: 1 }, hero: { backgroundColor: colors.lilac, borderRadius: 17, padding: 24, gap: 6, alignItems: 'center' }, wallet: { color: colors.ink, fontSize: 37, fontWeight: '900' } });
