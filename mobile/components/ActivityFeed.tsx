import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, Status } from '@/components/Primitives';
import { dateLabel, dayLabel, money } from '@/lib/format';
import { colors, paletteFor } from '@/lib/theme';
import type { AppData, Correction, Group, Payment, Settlement } from '@/lib/types';
import { useApp } from '@/providers/AppProvider';

type Row = (Payment & { type: 'payment' }) | ({ type: 'contribution'; id: string; groupId: string; userId: string; amountCents: number; createdAt: string; memberName?: string } & Partial<Pick<Payment, 'status' | 'merchant' | 'reason' | 'groupName' | 'movedFrom' | 'correction' | 'canFlag' | 'source' | 'paidByName' | 'note' | 'spentOn' | 'splitWith' | 'canDelete'>>);

export function ActivityFeed({ data, groupId, userId, limit }: { data: AppData; groupId?: string; userId?: string; limit?: number }) {
  const { mutate, busy } = useApp();
  const [moving, setMoving] = useState<{ id: string; toGroupId?: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const settlements = (data.settlements || []).filter(item => item.status === 'completed' && (!groupId || item.groupId === groupId) && !userId);
  const all: Row[] = [
    ...data.payments.map(item => ({ ...item, type: 'payment' as const })),
    ...data.contributions.map(item => ({ ...item, type: 'contribution' as const })),
  ];
  const rows = all.filter(item => (!groupId || item.groupId === groupId || item.movedFrom?.groupId === groupId) && (!userId || item.userId === userId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Settlement rows join the timeline by completion time.
  const timeline: (Row | (Settlement & { type: 'settlement' }))[] = [...rows, ...settlements.map(item => ({ ...item, type: 'settlement' as const, createdAt: item.completedAt || item.createdAt }))].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visible = limit ? timeline.slice(0, limit) : timeline;
  if (!visible.length) return <Empty title="A fresh start" text="Contributions and payments will appear here." />;
  async function requestMove(item: Row) {
    const owner = data.groups.find(entry => entry.id === item.groupId)?.ownerName || 'the group owner';
    const result = await mutate<Correction>(`/card-payments/${item.id}/correction`, { toGroupId: moving?.toGroupId }, 'POST', `Move sent to ${owner} for review.`);
    if (result) setMoving(null);
  }
  return <View>{visible.map(item => {
    if (item.type === 'settlement') return <SettlementRow key={`settlement-${item.id}`} item={item} group={data.groups.find(entry => entry.id === item.groupId)} showGroup={!groupId} />;
    const contribution = item.type === 'contribution';
    const group = data.groups.find(entry => entry.id === item.groupId);
    // A moved payment no longer counts in the group it left; show it there without the debit.
    const movedAway = Boolean(item.movedFrom) && (groupId ? groupId === item.movedFrom?.groupId : !group);
    const shownGroup = movedAway ? data.groups.find(entry => entry.id === item.movedFrom?.groupId) : group;
    const palette = paletteFor(shownGroup?.color);
    const groupName = movedAway ? item.movedFrom?.groupName : item.groupName || group?.name;
    const pendingMove = item.correction?.status === 'pending';
    const otherGroups = data.groups.filter(entry => entry.id !== item.groupId);
    const manual = item.source === 'manual';
    const firstName = (memberId: string) => (group || shownGroup)?.members.find(member => member.id === memberId)?.name.split(' ')[0];
    const details = item.type === 'payment' ? [item.note, item.splitWith ? (item.splitWith.length === 1 ? `Just for ${firstName(item.splitWith[0])}` : `Split between ${item.splitWith.map(firstName).filter(Boolean).join(', ')}`) : null].filter(Boolean).join(' · ') : '';
    return <View key={`${item.type}-${item.id}`} style={styles.row}>
      <View style={[styles.icon, { backgroundColor: contribution ? colors.successBg : palette.soft }]}><Ionicons name={contribution ? 'arrow-up' : manual ? 'receipt-outline' : 'card-outline'} size={18} color={contribution ? colors.success : palette.ink} /></View>
      <View style={styles.copy}><Text style={styles.title}>{contribution ? 'Wallet contribution' : item.merchant}</Text><View style={styles.metaRow}><Text style={styles.meta}>{manual ? `Paid manually by ${item.paidByName || item.memberName}` : item.memberName || 'Historical group expense'}</Text>{!groupId ? <><Text style={styles.meta}> · </Text><View style={[styles.groupDot, { backgroundColor: palette.gradient[0] }]} /><Text style={styles.meta}>{groupName || ''}</Text></> : null}</View><Text style={styles.date}>{manual && item.spentOn ? dayLabel(item.spentOn) : dateLabel(item.createdAt)}</Text></View>
      <View style={styles.value}><Text style={[styles.amount, contribution && styles.positive]}>{contribution ? '+' : item.status === 'captured' && !movedAway && !manual ? '−' : ''}{money(item.amountCents)}</Text>{item.status ? <Status status={movedAway ? 'moved' : pendingMove ? 'pending_move' : item.status} /> : null}</View>
      {item.reason ? <Text style={styles.reason}>{item.reason}</Text> : null}
      {details ? <View style={styles.note}><Ionicons name="receipt-outline" size={14} color={colors.muted} /><Text style={styles.noteText}>{details}</Text></View> : null}
      {item.movedFrom ? <View style={styles.note}><Ionicons name="swap-horizontal" size={14} color={colors.muted} /><Text style={styles.noteText}>{movedAway ? `Moved to ${item.groupName}` : `Moved from ${item.movedFrom.groupName}`} · approved by {item.movedFrom.approvedByName}</Text></View> : null}
      {pendingMove ? <View style={styles.note}><Ionicons name="flag-outline" size={14} color={colors.muted} /><Text style={styles.noteText}>Wrong card. {item.correction?.requestedByName} asked to move this to {item.correction?.toGroupName}.</Text></View> : null}
      {item.correction?.status === 'declined' && item.userId === data.user.id ? <Text style={styles.reason}>Move to {item.correction.toGroupName} declined: {item.correction.reason}</Text> : null}
      {item.status === 'requires_approval' && group?.canManage ? <View style={styles.review}><Text style={styles.reviewLabel}>Review as group owner</Text><View style={styles.reviewButtons}><Button small secondary disabled={busy} title="Decline" onPress={() => mutate(`/card-payments/${item.id}/decision`, { decision: 'decline' }, 'POST', 'Payment declined.')} /><Button small disabled={busy} title="Approve" onPress={() => mutate<{ status: string; reason?: string }>(`/card-payments/${item.id}/decision`, { decision: 'approve' }, 'POST', result => result.status === 'captured' ? 'Payment approved.' : result.reason || 'Payment declined.')} /></View></View> : null}
      {pendingMove && group?.canManage ? <View style={styles.review}><Text style={styles.reviewLabel}>Move to {item.correction?.toGroupName}?</Text><View style={styles.reviewButtons}><Button small secondary disabled={busy} title="Decline move" onPress={() => mutate(`/card-payments/${item.id}/correction/decision`, { decision: 'decline' }, 'POST', 'Move declined.')} /><Button small disabled={busy} title="Approve move" onPress={() => mutate<{ status: string; reason?: string }>(`/card-payments/${item.id}/correction/decision`, { decision: 'approve' }, 'POST', result => result.status === 'approved' ? `Moved to ${item.correction?.toGroupName}.` : result.reason || 'Move declined.')} /></View></View> : null}
      {item.canFlag && !movedAway ? moving?.id === item.id
        ? <View style={styles.moveForm}><Text style={styles.reviewLabel}>Move to</Text><View style={styles.chips}>{otherGroups.map(entry => { const selected = moving.toGroupId === entry.id; const entryPalette = paletteFor(entry.color); return <Pressable key={entry.id} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setMoving({ ...moving, toGroupId: entry.id })} style={[styles.chip, selected && { borderColor: entryPalette.gradient[0], backgroundColor: entryPalette.soft }]}><View style={[styles.groupDot, { backgroundColor: entryPalette.gradient[0] }]} /><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{entry.name}</Text></Pressable>; })}</View><View style={styles.reviewButtons}><Button small secondary title="Cancel" onPress={() => setMoving(null)} /><Button small disabled={busy || !moving.toGroupId} title="Request move" onPress={() => requestMove(item)} /></View></View>
        : <Pressable style={styles.flag} accessibilityRole="button" onPress={() => setMoving({ id: item.id, toGroupId: otherGroups[0]?.id })}><Ionicons name="flag-outline" size={14} color={colors.purple} /><Text style={styles.flagText}>Wrong card</Text></Pressable>
        : null}
      {item.canDelete ? deleting === item.id
        ? <View style={styles.review}><Text style={styles.reviewLabel}>Delete this expense for everyone?</Text><View style={styles.reviewButtons}><Button small secondary title="Keep" onPress={() => setDeleting(null)} /><Button small disabled={busy} title="Delete expense" onPress={async () => { if (await mutate(`/manual-expenses/${item.id}`, {}, 'DELETE', 'Expense deleted.')) setDeleting(null); }} /></View></View>
        : <Pressable style={styles.flag} accessibilityRole="button" onPress={() => setDeleting(item.id)}><Ionicons name="trash-outline" size={14} color={colors.purple} /><Text style={styles.flagText}>Delete</Text></Pressable>
        : null}
    </View>;
  })}</View>;
}

const first = (name?: string | null) => name?.split(' ')[0] || '';
function SettlementRow({ item, group, showGroup }: { item: Settlement; group?: Group; showGroup: boolean }) {
  // Direct transfers happen outside the wallet; payouts and top-up refunds leave it.
  const direct = item.kind === 'transfer';
  const palette = paletteFor(group?.color);
  const detail = direct ? `recorded by ${first(item.recordedByName)}` : item.kind === 'top_up' ? `${first(item.fromName)} topped up the wallet` : item.recordedBy === item.toUserId ? `${first(item.toName)} closed out` : `paid out by ${first(item.recordedByName)}`;
  return <View style={styles.row}>
    <View style={[styles.icon, { backgroundColor: palette.soft }]}><Ionicons name="swap-horizontal" size={18} color={palette.ink} /></View>
    <View style={styles.copy}><Text style={styles.title}>{direct ? `${first(item.fromName)} paid ${first(item.toName)} directly` : `Refund to ${first(item.toName)}`}</Text><View style={styles.metaRow}><Text style={styles.meta}>Settle up · {detail}</Text>{showGroup ? <><Text style={styles.meta}> · </Text><View style={[styles.groupDot, { backgroundColor: palette.gradient[0] }]} /><Text style={styles.meta}>{item.groupName}</Text></> : null}</View><Text style={styles.date}>{dateLabel(item.completedAt || item.createdAt)}</Text></View>
    <View style={styles.value}><Text style={styles.amount}>{direct ? '' : '−'}{money(item.amountCents)}</Text></View>
  </View>;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, flexWrap: 'wrap' }, icon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1, minWidth: 120 }, title: { color: colors.ink, fontSize: 14, fontWeight: '700' }, metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 3 }, meta: { color: colors.muted, fontSize: 12 }, groupDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 }, date: { color: colors.subtle, fontSize: 11, marginTop: 3 }, value: { alignItems: 'flex-end', gap: 5 }, amount: { color: colors.ink, fontSize: 14, fontWeight: '800' }, positive: { color: colors.success }, reason: { width: '100%', paddingLeft: 49, color: colors.danger, fontSize: 12, lineHeight: 18 }, note: { width: '100%', paddingLeft: 49, flexDirection: 'row', gap: 6, alignItems: 'flex-start' }, noteText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 }, review: { width: '100%', paddingLeft: 49, gap: 9 }, reviewLabel: { color: colors.muted, fontSize: 12 }, reviewButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, flag: { marginLeft: 49, flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 }, flagText: { color: colors.purple, fontSize: 13, fontWeight: '700' }, moveForm: { width: '100%', marginLeft: 49, maxWidth: '86%', gap: 9, backgroundColor: '#faf8fc', borderRadius: 10, padding: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { flexDirection: 'row', alignItems: 'center', borderRadius: 99, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingVertical: 7, paddingHorizontal: 11 }, chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, chipTextSelected: { color: colors.ink } });
