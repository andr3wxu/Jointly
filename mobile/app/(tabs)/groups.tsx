import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CardFace } from '@/components/CardFace';
import { ColorPicker } from '@/components/ColorPicker';
import { GroupTile } from '@/components/GroupTile';
import { Avatar, Button, Field, LoadingState, Panel, ScreenHeading } from '@/components/Primitives';
import { Screen } from '@/components/Screen';
import { request } from '@/lib/api';
import { colors, type GroupColor } from '@/lib/theme';
import { useApp } from '@/providers/AppProvider';

export default function GroupsScreen() {
  const { data, error, refresh, mutate, busy } = useApp();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'trip' | 'home' | 'everyday'>('trip');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<GroupColor>('lilac');
  const [chosen, setChosen] = useState<GroupColor | null>(null);
  // Suggest the colour the selected members see least, until the creator picks one themselves.
  useEffect(() => {
    if (!creating) return;
    let current = true;
    request<{ color: GroupColor }>(`/groups/suggested-color?memberIds=${encodeURIComponent(memberIds.join(','))}`).then(result => { if (current) setSuggested(result.color); }).catch(() => {});
    return () => { current = false; };
  }, [creating, memberIds]);
  if (!data) return <LoadingState error={error} retry={refresh} />;
  const color = chosen || suggested;
  async function create() {
    const result = await mutate<{ id: string }>('/groups', { name, kind, memberIds, color }, 'POST', 'Group created. Your card is ready.');
    if (result) { setCreating(false); setName(''); setMemberIds([]); setChosen(null); router.push(`/groups/${result.id}`); }
  }
  return <Screen><ScreenHeading eyebrow="BETTER TOGETHER" title="Your groups" text="Separate plans. Separate wallets. All in one place." action={<Button title={creating ? 'Cancel' : 'New group'} icon={creating ? 'close' : 'add'} secondary={creating} onPress={() => setCreating(value => !value)} />} />
    {creating ? <Panel style={styles.form}><Text style={styles.formTitle}>Create a group</Text><Field label="Group name" placeholder="e.g. Summer in Lisbon" value={name} onChangeText={setName} maxLength={60} />
      <Text style={styles.label}>Group type</Text><View style={styles.options}>{(['trip', 'home', 'everyday'] as const).map(value => <Option key={value} label={value[0].toUpperCase() + value.slice(1)} selected={kind === value} onPress={() => setKind(value)} />)}</View>
      <View><Text style={styles.label}>Card colour</Text><Text style={styles.help}>Everyone in the group sees this colour. We start you on the one your members use least.</Text></View>
      <ColorPicker value={color} suggested={suggested} onChange={setChosen} />
      <View style={styles.preview}><CardFace card={{ kind, color, groupName: name.trim() || 'Your new group', ownerName: data.user.name, last4: '0000', status: 'active' }} /></View>
      <View><Text style={styles.label}>Add demo members</Text><Text style={styles.help}>You’ll be the owner.</Text></View>{data.contacts.map(person => { const selected = memberIds.includes(person.id); return <Pressable key={person.id} onPress={() => setMemberIds(selected ? memberIds.filter(id => id !== person.id) : [...memberIds, person.id])} style={[styles.contact, selected && styles.contactSelected]}><Avatar user={person} size={32} /><Text style={styles.contactName}>{person.name}</Text><Ionicons name={selected ? 'checkbox' : 'square-outline'} color={selected ? colors.purple : colors.subtle} size={22} /></Pressable>; })}
      <Button title={busy ? 'Creating…' : 'Create group & your card'} disabled={busy || name.trim().length < 2} icon="arrow-forward" onPress={create} />
    </Panel> : null}
    <View style={styles.list}>{data.groups.map(group => <GroupTile key={group.id} group={group} onPress={() => router.push(`/groups/${group.id}`)} />)}</View>
  </Screen>;
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={[styles.option, selected && styles.optionSelected]}><Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text></Pressable>; }
const styles = StyleSheet.create({ list: { gap: 13 }, preview: { width: '100%' }, form: { gap: 16 }, formTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' }, label: { color: '#6f6379', fontSize: 13, fontWeight: '600' }, help: { color: colors.muted, fontSize: 12, marginTop: 3 }, options: { flexDirection: 'row', gap: 8 }, option: { flex: 1, padding: 11, alignItems: 'center', borderRadius: 9, borderWidth: 1, borderColor: colors.line }, optionSelected: { backgroundColor: colors.lilac, borderColor: '#b8a9d2' }, optionText: { color: colors.muted, fontSize: 13, fontWeight: '600' }, optionTextSelected: { color: colors.purple }, contact: { flexDirection: 'row', gap: 11, alignItems: 'center', padding: 11, borderRadius: 10, borderWidth: 1, borderColor: colors.line }, contactSelected: { backgroundColor: '#faf8fd', borderColor: '#cbbfe0' }, contactName: { color: colors.ink, fontSize: 14, fontWeight: '600', flex: 1 } });
