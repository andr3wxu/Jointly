import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { colors, shadow } from '@/lib/theme';
import type { User } from '@/lib/types';

export function Avatar({ user, size = 36 }: { user: User; size?: number }) {
  const backgrounds = { lilac: colors.lilac, green: colors.green, blue: colors.blue, gold: colors.gold };
  return <View accessibilityLabel={user.name} style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: backgrounds[user.tone || 'lilac'] }]}><Text style={styles.avatarText}>{user.initial || user.name?.[0]}</Text></View>;
}

export function ScreenHeading({ eyebrow, title, text, action }: { eyebrow?: string; title: string; text?: string; action?: ReactNode }) {
  return <View style={styles.heading}><View style={styles.headingCopy}>{eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}<Text style={styles.h1}>{title}</Text>{text ? <Text style={styles.muted}>{text}</Text> : null}</View>{action}</View>;
}

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[styles.panel, shadow, style]}>{children}</View>;
}

export function Button({ title, onPress, disabled, icon, secondary, small }: { title: string; onPress?: () => void; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap; secondary?: boolean; small?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, small && styles.smallButton, disabled && styles.disabled, pressed && !disabled && styles.pressed]}><Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>{icon ? <Ionicons name={icon} size={small ? 15 : 18} color={secondary ? colors.purple : '#fff'} /> : null}</Pressable>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput placeholderTextColor="#b8afc1" style={styles.input} {...props} /></View>;
}

export function Status({ status }: { status: string }) {
  const label: Record<string, string> = { active: 'Active', inactive: 'Inactive', captured: 'Completed', requires_approval: 'Needs approval', declined: 'Declined', moved: 'Moved', pending_move: 'Move requested' };
  const danger = status === 'declined' || status === 'inactive';
  const pending = status === 'requires_approval' || status === 'pending_move';
  const neutral = status === 'moved';
  return <View style={[styles.badge, danger && styles.badgeDanger, pending && styles.badgePending, neutral && styles.badgeNeutral]}><View style={[styles.dot, danger && styles.dotDanger, pending && styles.dotPending, neutral && styles.dotNeutral]} /><Text style={[styles.badgeText, danger && styles.badgeDangerText, pending && styles.badgePendingText, neutral && styles.badgeNeutralText]}>{label[status] || status}</Text></View>;
}

export function Empty({ title, text }: { title: string; text: string }) {
  return <View style={styles.empty}><Ionicons name="wallet-outline" size={32} color="#a997bd" /><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.muted}>{text}</Text></View>;
}

export function LoadingState({ error, retry }: { error?: string; retry: () => void }) {
  return <View style={styles.loading}><Text style={styles.wordmark}>jointly<Text style={{ color: colors.purple }}>•</Text></Text>{error ? <><Text style={styles.errorText}>{error}</Text><Button title="Try again" onPress={retry} /></> : <><ActivityIndicator color={colors.purple} /><Text style={styles.muted}>Opening your wallets…</Text></>}</View>;
}

// A centred confirmation dialog. Tapping the backdrop or the Android back button cancels.
export function ConfirmModal({ visible, title, children, confirmTitle, onConfirm, onCancel, busy }: { visible: boolean; title: string; children?: ReactNode; confirmTitle: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
    <Pressable style={modalStyles.backdrop} onPress={onCancel}><Pressable style={modalStyles.sheet} onPress={() => {}} accessibilityViewIsModal>
      <Text style={modalStyles.title}>{title}</Text>{children}
      <View style={modalStyles.buttons}><Button disabled={busy} title={confirmTitle} onPress={onConfirm} /><Button secondary title="Cancel" onPress={onCancel} /></View>
    </Pressable></Pressable>
  </Modal>;
}
const modalStyles = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: '#26263866', justifyContent: 'center', padding: 20 }, sheet: { backgroundColor: '#fff', borderRadius: 16, padding: 22, gap: 8 }, title: { color: colors.ink, fontSize: 17, fontWeight: '800', marginBottom: 2 }, buttons: { gap: 10, marginTop: 14 } });

const styles = StyleSheet.create({
  heading: { gap: 16, marginBottom: 24 }, headingCopy: { gap: 5 }, eyebrow: { color: '#858199', fontSize: 11, fontWeight: '700', letterSpacing: 1.6 },
  h1: { color: colors.ink, fontSize: 31, lineHeight: 38, fontWeight: '800', letterSpacing: -1.1 }, muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  panel: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 20 },
  avatar: { alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#725f91', fontSize: 12, fontWeight: '700' },
  button: { minHeight: 46, paddingHorizontal: 17, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.purple, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '700' }, secondaryButton: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#dcd3e9' }, secondaryText: { color: colors.purple }, smallButton: { minHeight: 36, paddingVertical: 8, paddingHorizontal: 13 }, disabled: { opacity: 0.45 }, pressed: { opacity: 0.78 },
  field: { gap: 7 }, label: { color: '#6f6379', fontSize: 13, fontWeight: '600' }, input: { minHeight: 48, borderWidth: 1, borderColor: '#e5dfeb', borderRadius: 10, paddingHorizontal: 14, backgroundColor: '#fff', color: colors.ink, fontSize: 16 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.successBg, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99 },
  badgeText: { color: colors.success, fontSize: 11, fontWeight: '700' }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.success }, badgeDanger: { backgroundColor: colors.dangerBg }, badgeDangerText: { color: colors.danger }, dotDanger: { backgroundColor: colors.danger }, badgePending: { backgroundColor: '#f7f0dc' }, badgePendingText: { color: '#9a7c35' }, dotPending: { backgroundColor: '#9a7c35' }, badgeNeutral: { backgroundColor: '#eff0f4' }, badgeNeutralText: { color: '#6f7486' }, dotNeutral: { backgroundColor: '#6f7486' },
  empty: { alignItems: 'center', paddingVertical: 30, gap: 7 }, emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  loading: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 20 }, wordmark: { color: colors.ink, fontSize: 38, fontWeight: '900', letterSpacing: -2 }, errorText: { color: colors.danger, textAlign: 'center', lineHeight: 21 },
});

export const primitiveStyles = styles;
