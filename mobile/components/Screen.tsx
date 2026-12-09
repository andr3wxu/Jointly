import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '@/providers/AppProvider';
import { colors } from '@/lib/theme';

export function Screen({ children, noScroll = false, includeTopInset = true }: { children: ReactNode; noScroll?: boolean; includeTopInset?: boolean }) {
  const { refresh, loading } = useApp();
  const content = noScroll ? <View style={styles.content}>{children}</View> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.purple} />}>{children}</ScrollView>;
  return <SafeAreaView edges={includeTopInset ? ['top', 'left', 'right'] : ['left', 'right']} style={styles.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>{content}</KeyboardAvoidingView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, flex: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 36, gap: 18 } });
