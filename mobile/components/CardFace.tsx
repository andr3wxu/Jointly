import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import type { Card } from '@/lib/types';

export function CardFace({ card }: { card: Card }) {
  const gradients = { trip: ['#6d5a97', '#a292bb'], home: ['#3f7068', '#96b4a6'], everyday: ['#455e8c', '#9aa8c7'] } as const;
  return <LinearGradient colors={gradients[card.kind]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, card.status === 'inactive' && styles.inactive]}>
    <View style={styles.top}><Text style={styles.wordmark}>jointly<Text style={styles.dot}>•</Text></Text><Text style={styles.simulated}>SIMULATED</Text></View>
    <Text numberOfLines={1} style={styles.group}>{card.groupName}</Text>
    <View style={styles.hardware}><Ionicons name="hardware-chip-outline" size={34} color="#f7f1ff" /><Ionicons name="wifi-outline" size={23} color="#ffffff99" /></View>
    <Text style={styles.number}>••••   ••••   ••••   {card.last4}</Text>
    <View style={styles.bottom}><Text style={styles.bottomText}>{card.ownerName.toUpperCase()}</Text><Text style={styles.bottomText}>{card.status === 'inactive' ? 'INACTIVE' : 'GROUP WALLET'}</Text></View>
  </LinearGradient>;
}

const styles = StyleSheet.create({ card: { width: '100%', aspectRatio: 1.586, borderRadius: 20, padding: 22, justifyContent: 'space-between', overflow: 'hidden' }, inactive: { opacity: 0.55 }, top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, wordmark: { color: '#fff', fontWeight: '900', fontSize: 26, letterSpacing: -1.5 }, dot: { color: '#d8cff0' }, simulated: { color: '#ffffffb8', fontSize: 9, fontWeight: '700', letterSpacing: 1.4 }, group: { color: '#f4edffdb', fontSize: 12 }, hardware: { flexDirection: 'row', alignItems: 'center', gap: 9 }, number: { color: '#fff', fontSize: 17, fontWeight: '600', letterSpacing: 1 }, bottom: { flexDirection: 'row', justifyContent: 'space-between' }, bottomText: { color: '#f8f4ffcc', fontSize: 9, fontWeight: '700', letterSpacing: 0.8 } });
