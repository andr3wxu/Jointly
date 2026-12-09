import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/lib/theme';

const icons: Record<string, keyof typeof Ionicons.glyphMap> = { index: 'home-outline', groups: 'people-outline', cards: 'card-outline', activity: 'receipt-outline' };

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return <Tabs screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: colors.purple, tabBarInactiveTintColor: '#91899b', tabBarStyle: { height: 62 + insets.bottom, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8), backgroundColor: '#fffffffa', borderTopColor: colors.line }, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' }, tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name] || 'ellipse-outline'} size={size} color={color as string} /> })}>
    <Tabs.Screen name="index" options={{ title: 'Overview' }} />
    <Tabs.Screen name="groups" options={{ title: 'Groups' }} />
    <Tabs.Screen name="cards" options={{ title: 'Cards' }} />
    <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
  </Tabs>;
}
