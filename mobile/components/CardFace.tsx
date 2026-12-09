import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import patterns from '../../shared/card-patterns.json';
import { paletteFor } from '@/lib/theme';
import type { Card } from '@/lib/types';

type CardLook = Pick<Card, 'kind' | 'color' | 'groupName' | 'ownerName' | 'last4' | 'status'>;

type PatternItem = { d: string; transform?: string; dash?: string; width?: number; fill?: boolean };
const kindPatterns = patterns.kinds as Record<Card['kind'], PatternItem[]>;

// Faint line-art for the group kind (shared with the web app): flight paths, a skyline, or a sunburst.
// Lines are drawn solid and the whole layer is faded at once, so overlapping strokes never look brighter or broken.
// Keyed by kind so switching kinds remounts the drawing: react-native-svg can keep a stale `transform`
// on a reused Path when the new props omit it, which shifted the lines out of place.
export function CardPattern({ kind }: { kind: Card['kind'] }) {
  return <Svg key={kind} pointerEvents="none" style={StyleSheet.absoluteFill} viewBox={patterns.viewBox} preserveAspectRatio="xMaxYMax slice">
    <G opacity={patterns.opacity}>
      {(kindPatterns[kind] || kindPatterns.everyday).map((item, index) => <Path key={`${kind}-${index}`} d={item.d} transform={item.transform} strokeDasharray={item.dash} stroke="#fff" strokeWidth={item.width ?? 1.5} strokeLinecap="round" strokeLinejoin="round" fill={item.fill ? '#fff' : 'none'} />)}
    </G>
  </Svg>;
}

// Same proportions as the web card (src/styles.css), measured from the card's own width,
// so text and the kind pattern line up identically at every size.
export function CardFace({ card }: { card: CardLook }) {
  const palette = paletteFor(card.color);
  const [width, setWidth] = useState(0);
  const w = width || 340;
  const u = (percent: number) => (w * percent) / 100;
  return <LinearGradient onLayout={event => setWidth(event.nativeEvent.layout.width)} colors={palette.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, { paddingVertical: u(6.5), paddingHorizontal: u(7) }, card.status === 'inactive' && styles.inactive]}>
    <CardPattern kind={card.kind} />
    <Text numberOfLines={2} style={[styles.group, { fontSize: u(6.4), lineHeight: u(6.4) * 1.2, letterSpacing: -u(0.15) }]}>{card.groupName}</Text>
    <View style={[styles.hardware, { gap: u(1.8) }]}>
      <Svg width={u(9)} height={u(9)} viewBox="0 0 24 24" fill="none" stroke="#ecd6a9c9" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><Rect x={3} y={5} width={18} height={14} rx={3} fill="#edcf8a20" /><Path d="M9 5v14m6-14v14M3 12h6m6 0h6" /></Svg>
      <Svg width={u(5)} height={u(5)} viewBox="0 0 24 24" fill="none" stroke="#ffffff90" strokeWidth={1.7} strokeLinecap="round"><Path d="M7 10a4 4 0 0 1 0 4m4-7a9 9 0 0 1 0 10m4-13a14 14 0 0 1 0 16" /></Svg>
    </View>
    <View style={[styles.number, { gap: u(5.5), marginTop: u(2.5), marginBottom: u(3.5) }]}>{['••••', '••••', '••••', card.last4].map((part, index) => <Text key={index} style={[styles.numberText, { fontSize: u(5.1), letterSpacing: u(0.5) }]}>{part}</Text>)}</View>
    <View style={styles.bottom}><Text style={[styles.bottomText, { fontSize: Math.max(8, u(2.4)), letterSpacing: u(0.25) }]}>{card.ownerName.toUpperCase()}</Text><Text accessibilityLabel="Jointly" style={[styles.wordmark, { fontSize: u(4.4), letterSpacing: -u(0.2) }]}>jointly<Text style={styles.dot}>•</Text></Text></View>
  </LinearGradient>;
}

const styles = StyleSheet.create({ card: { width: '100%', aspectRatio: 1.586, borderRadius: 20, overflow: 'hidden' }, inactive: { opacity: 0.55 }, group: { maxWidth: '72%', color: '#fff', fontWeight: '800' }, hardware: { flexDirection: 'row', alignItems: 'center', marginTop: 'auto' }, number: { flexDirection: 'row', alignItems: 'center' }, numberText: { color: '#fff', fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }, bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, bottomText: { color: '#eee6f7' }, wordmark: { color: '#ffffffe6', fontWeight: '800' }, dot: { color: '#ffffffa6' } });
