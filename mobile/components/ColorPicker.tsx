import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { GROUP_COLOR_IDS, groupColors, type GroupColor } from '@/lib/theme';

// Swatches only; the colour name is the accessible label, and the selected swatch also shows a check.
export function ColorPicker({ value, suggested, disabled, onChange }: { value: GroupColor; suggested?: string; disabled?: boolean; onChange: (color: GroupColor) => void }) {
  return <View accessibilityRole="radiogroup" style={styles.options}>{GROUP_COLOR_IDS.map(id => {
    const palette = groupColors[id];
    const selected = value === id;
    return <Pressable key={id} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }} accessibilityLabel={`${palette.label}${suggested === id ? ', suggested' : ''}`} onPress={() => onChange(id)} style={[styles.option, selected && { borderColor: palette.gradient[0] }, disabled && !selected && styles.disabled]}>
      <LinearGradient colors={palette.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.swatch}>{selected ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}</LinearGradient>
    </Pressable>;
  })}</View>;
}

const styles = StyleSheet.create({ options: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, option: { padding: 3, borderRadius: 99, borderWidth: 2, borderColor: 'transparent' }, swatch: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.5 } });
