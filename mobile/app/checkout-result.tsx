import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Primitives';
import { colors } from '@/lib/theme';
import { useApp } from '@/providers/AppProvider';

export default function CheckoutResultScreen() {
  const { checkout, group } = useLocalSearchParams<{ checkout?: string; group?: string }>();
  const { refresh } = useApp();
  useEffect(() => { refresh(); }, [refresh]);
  const success = checkout === 'success';
  return <SafeAreaView style={styles.screen}><Text style={styles.mark}>{success ? '✓' : '×'}</Text><Text style={styles.title}>{success ? 'Checkout finished' : 'Checkout cancelled'}</Text><Text style={styles.text}>{success ? 'Your wallet will update when Stripe confirms the payment.' : 'No contribution has been added.'}</Text><Button title={success ? 'View group' : 'Back to contribution'} onPress={() => success && group ? router.replace(`/groups/${group}`) : router.replace({ pathname: '/contribute', params: group ? { groupId: group } : {} })} /></SafeAreaView>;
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 }, mark: { color: colors.purple, fontSize: 48, fontWeight: '800' }, title: { color: colors.ink, fontSize: 28, fontWeight: '900' }, text: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginBottom: 8 } });
