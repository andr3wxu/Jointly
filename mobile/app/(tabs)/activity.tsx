import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActivityFeed } from '@/components/ActivityFeed';
import { LoadingState, Panel, ScreenHeading } from '@/components/Primitives';
import { Screen } from '@/components/Screen';
import { colors } from '@/lib/theme';
import { useApp } from '@/providers/AppProvider';

export default function ActivityScreen() {
  const { data, error, refresh } = useApp();
  const [groupId, setGroupId] = useState('');
  if (!data) return <LoadingState error={error} retry={refresh} />;
  return <Screen><ScreenHeading eyebrow="THE SHARED PICTURE" title="Activity" text="Contributions and payments across your group wallets." />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}><Chip title="All groups" selected={!groupId} onPress={() => setGroupId('')} />{data.groups.map(group => <Chip key={group.id} title={group.name} selected={groupId === group.id} onPress={() => setGroupId(group.id)} />)}</ScrollView>
    <Panel><ActivityFeed data={data} groupId={groupId || undefined} /></Panel>
  </Screen>;
}

function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={[styles.chip, selected && styles.selected]}><Text style={[styles.chipText, selected && styles.selectedText]}>{title}</Text></Pressable>; }
const styles = StyleSheet.create({ filters: { gap: 9 }, chip: { borderRadius: 99, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingVertical: 9, paddingHorizontal: 14 }, selected: { backgroundColor: colors.purple, borderColor: colors.purple }, chipText: { color: colors.muted, fontWeight: '600', fontSize: 13 }, selectedText: { color: '#fff' } });
