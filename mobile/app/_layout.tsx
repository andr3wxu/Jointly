import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from '@/providers/AppProvider';
import { AppChrome } from '@/components/AppChrome';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  return <AppProvider><StatusBar style="dark" /><Stack screenOptions={{ headerStyle: { backgroundColor: colors.canvas }, headerShadowVisible: false, headerTintColor: colors.ink, headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: colors.canvas } }}>
    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    <Stack.Screen name="groups/[id]" options={{ title: 'Group', headerBackTitle: 'Groups' }} />
    <Stack.Screen name="contribute" options={{ title: 'Contribute', presentation: 'modal' }} />
    <Stack.Screen name="checkout-result" options={{ headerShown: false }} />
  </Stack><AppChrome /></AppProvider>;
}
