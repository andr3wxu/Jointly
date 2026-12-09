import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActivityFeed } from '@/components/ActivityFeed';
import { CardFace } from '@/components/CardFace';
import { GroupTile } from '@/components/GroupTile';
import { Button, LoadingState, Panel, ScreenHeading } from '@/components/Primitives';
import { Screen } from '@/components/Screen';
import { money } from '@/lib/format';
import { colors } from '@/lib/theme';
import { useApp } from '@/providers/AppProvider';

export default function HomeScreen() {
  const { data, error, refresh } = useApp();
  if (!data) return <LoadingState error={error} retry={refresh} />;
  const card = data.cards.find(item => item.isDefault);
  const total = data.groups.reduce((sum, group) => sum + group.balanceCents, 0);
  return <Screen><ScreenHeading eyebrow="A LITTLE MORE TOGETHER" title={`Hey, ${data.user.name.split(' ')[0]}.`} text="One place for the money you share." />
    <View style={styles.summary}><Text style={styles.eyebrow}>ACROSS YOUR GROUP WALLETS</Text><Text style={styles.amount}>{money(total)}</Text><Text style={styles.description}>Shared balances, ready for your next plan.</Text><View style={styles.metrics}><View><Text style={styles.metricValue}>{data.groups.length}</Text><Text style={styles.metricLabel}>groups</Text></View><View><Text style={styles.metricValue}>{data.cards.filter(item => item.status === 'active').length}</Text><Text style={styles.metricLabel}>active cards</Text></View></View><View style={styles.contribute}><Button title="Contribute" icon="add" onPress={() => router.push('/contribute')} /></View></View>
    {card ? <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Your default card</Text><Pressable onPress={() => router.push('/cards')}><Text style={styles.link}>All cards ›</Text></Pressable></View><Pressable onPress={() => router.push({ pathname: '/cards', params: { cardId: card.id } })}><CardFace card={card} /></Pressable></View> : null}
    <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Your groups</Text><Pressable onPress={() => router.push('/groups')}><Text style={styles.link}>Manage groups ›</Text></Pressable></View>{data.groups.slice(0, 3).map(group => <GroupTile key={group.id} group={group} onPress={() => router.push(`/groups/${group.id}`)} />)}</View>
    <Panel><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Recent activity</Text><Pressable onPress={() => router.push('/activity')}><Text style={styles.link}>View all ›</Text></Pressable></View><ActivityFeed data={data} limit={5} /></Panel>
  </Screen>;
}

const styles = StyleSheet.create({ contribute: { alignSelf: 'stretch', marginTop: 18 }, summary: { backgroundColor: '#eee8f8', borderRadius: 18, padding: 23, gap: 6 }, eyebrow: { color: '#7f7590', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }, amount: { color: colors.ink, fontSize: 39, fontWeight: '900', letterSpacing: -1.4 }, description: { color: colors.muted, fontSize: 13 }, metrics: { flexDirection: 'row', gap: 36, marginTop: 22 }, metricValue: { color: colors.ink, fontSize: 19, fontWeight: '800' }, metricLabel: { color: colors.muted, fontSize: 11 }, section: { gap: 13 }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' }, link: { color: colors.purple, fontSize: 13, fontWeight: '700' } });
