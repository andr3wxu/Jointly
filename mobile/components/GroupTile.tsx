import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/components/Primitives';
import { money } from '@/lib/format';
import { colors, paletteFor, shadow } from '@/lib/theme';
import type { Group } from '@/lib/types';

export function GroupTile({ group, onPress }: { group: Group; onPress: () => void }) {
  const icon = group.kind === 'trip' ? 'airplane-outline' : group.kind === 'home' ? 'home-outline' : 'people-outline';
  const palette = paletteFor(group.color);
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.tile, shadow, { borderTopColor: palette.gradient[0] }, pressed && styles.pressed]}>
    <View style={styles.top}><View style={[styles.groupIcon, { backgroundColor: palette.soft }]}><Ionicons name={icon} size={20} color={palette.ink} /></View><Text style={styles.members}>{group.members.length} member{group.members.length === 1 ? '' : 's'}</Text><Ionicons name="chevron-forward" size={17} color={colors.subtle} /></View>
    <Text style={styles.name}>{group.name}</Text><Text style={styles.caption}>Shared wallet</Text><Text style={styles.balance}>{money(group.balanceCents)}</Text>
    <View style={styles.footer}><View style={styles.avatars}>{group.members.slice(0, 4).map((member, index) => <View key={member.id} style={{ marginLeft: index ? -6 : 0 }}><Avatar user={member} size={27} /></View>)}</View><View style={styles.rules}><Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} /><Text style={styles.rulesText}>Rules enabled</Text></View></View>
  </Pressable>;
}

const styles = StyleSheet.create({ tile: { backgroundColor: '#fff', borderColor: colors.line, borderWidth: 1, borderTopWidth: 3, borderRadius: 15, padding: 19, gap: 4 }, pressed: { opacity: 0.75 }, top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }, groupIcon: { width: 39, height: 39, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, members: { color: colors.muted, fontSize: 12, flex: 1 }, name: { color: colors.ink, fontSize: 16, fontWeight: '800' }, caption: { color: colors.muted, fontSize: 12 }, balance: { color: colors.ink, fontSize: 24, fontWeight: '800', marginVertical: 8 }, footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, avatars: { flexDirection: 'row' }, rules: { flexDirection: 'row', gap: 4, alignItems: 'center' }, rulesText: { color: colors.muted, fontSize: 11 } });
