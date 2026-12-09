import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Empty, Status } from '@/components/Primitives';
import { dateLabel, money } from '@/lib/format';
import { colors } from '@/lib/theme';
import type { AppData } from '@/lib/types';
import { useApp } from '@/providers/AppProvider';

export function ActivityFeed({ data, groupId, userId, limit }: { data: AppData; groupId?: string; userId?: string; limit?: number }) {
  const { mutate, busy } = useApp();
  const rows = [
    ...data.payments.map(item => ({ ...item, type: 'payment' as const })),
    ...data.contributions.map(item => ({ ...item, type: 'contribution' as const, status: undefined, merchant: undefined, reason: undefined })),
  ].filter(item => (!groupId || item.groupId === groupId) && (!userId || item.userId === userId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visible = limit ? rows.slice(0, limit) : rows;
  if (!visible.length) return <Empty title="A fresh start" text="Contributions and payments will appear here." />;
  return <View>{visible.map(item => {
    const contribution = item.type === 'contribution';
    const group = data.groups.find(entry => entry.id === item.groupId);
    return <View key={`${item.type}-${item.id}`} style={styles.row}>
      <View style={[styles.icon, contribution && styles.iconGreen]}><Ionicons name={contribution ? 'arrow-up' : 'card-outline'} size={18} color={contribution ? colors.success : '#9e8ab5'} /></View>
      <View style={styles.copy}><Text style={styles.title}>{contribution ? 'Wallet contribution' : item.merchant}</Text><Text style={styles.meta}>{item.memberName || 'Historical group expense'}{!groupId ? ` · ${group?.name || ''}` : ''}</Text><Text style={styles.date}>{dateLabel(item.createdAt)}</Text></View>
      <View style={styles.value}><Text style={[styles.amount, contribution && styles.positive]}>{contribution ? '+' : item.status === 'captured' ? '−' : ''}{money(item.amountCents)}</Text>{item.status ? <Status status={item.status} /> : null}</View>
      {item.reason ? <Text style={styles.reason}>{item.reason}</Text> : null}
      {item.status === 'requires_approval' && group?.canManage ? <View style={styles.review}><Text style={styles.reviewLabel}>Review as group owner</Text><View style={styles.reviewButtons}><Button small secondary disabled={busy} title="Decline" onPress={() => mutate(`/card-payments/${item.id}/decision`, { decision: 'decline' }, 'POST', 'Payment declined.')} /><Button small disabled={busy} title="Approve" onPress={() => mutate<{ status: string; reason?: string }>(`/card-payments/${item.id}/decision`, { decision: 'approve' }, 'POST', result => result.status === 'captured' ? 'Payment approved.' : result.reason || 'Payment declined.')} /></View></View> : null}
    </View>;
  })}</View>;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, flexWrap: 'wrap' }, icon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lilac }, iconGreen: { backgroundColor: colors.successBg }, copy: { flex: 1, minWidth: 120 }, title: { color: colors.ink, fontSize: 14, fontWeight: '700' }, meta: { color: colors.muted, fontSize: 12, marginTop: 3 }, date: { color: colors.subtle, fontSize: 11, marginTop: 3 }, value: { alignItems: 'flex-end', gap: 5 }, amount: { color: colors.ink, fontSize: 14, fontWeight: '800' }, positive: { color: colors.success }, reason: { width: '100%', paddingLeft: 49, color: colors.danger, fontSize: 12, lineHeight: 18 }, review: { width: '100%', paddingLeft: 49, gap: 9 }, reviewLabel: { color: colors.muted, fontSize: 12 }, reviewButtons: { flexDirection: 'row', gap: 9 } });
