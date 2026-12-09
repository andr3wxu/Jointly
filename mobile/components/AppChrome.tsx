import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '@/providers/AppProvider';
import { colors, shadow } from '@/lib/theme';

export function AppChrome() {
  const { error, notice, clearError, clearNotice } = useApp();
  const message = error || notice;
  if (!message) return null;
  return <View pointerEvents="box-none" style={styles.wrap}><View style={[styles.toast, error && styles.error, shadow]}><Ionicons name={error ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={20} color={error ? colors.danger : '#fff'} /><Text style={[styles.text, error && styles.errorText]}>{message}</Text><Pressable accessibilityLabel="Dismiss notification" onPress={error ? clearError : clearNotice}><Ionicons name="close" size={20} color={error ? colors.danger : '#fff'} /></Pressable></View></View>;
}

const styles = StyleSheet.create({ wrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', alignItems: 'center', padding: 18, paddingBottom: 92 }, toast: { maxWidth: 560, width: '100%', backgroundColor: '#393143', borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, error: { backgroundColor: colors.dangerBg, borderColor: '#efd6db', borderWidth: 1 }, text: { color: '#fff', fontSize: 13, lineHeight: 18, flex: 1 }, errorText: { color: colors.danger } });
