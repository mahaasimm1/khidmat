import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { listEvents } from '../../api/events';
import { listMyAssignments } from '../../api/volunteers';
import { formatDate } from '../../components/format';
import { colors, isUpcoming, REG_STATUS, skillLabel } from '../../components/people';

export default function EventsScreen({ navigation }) {
  const [events, setEvents] = useState([]);
  const [myStatus, setMyStatus] = useState({});
  const [showPast, setShowPast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [ev, mine] = await Promise.all([listEvents(), listMyAssignments().catch(() => ({ assignments: [] }))]);
      setEvents(ev.events || []);
      setMyStatus(Object.fromEntries((mine.assignments || []).map((a) => [String(a.event_id), a.status])));
    } catch (err) {
      setError(err.message || 'Unable to load events.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const upcoming = events.filter(isUpcoming);
  const past = events.filter((e) => !isUpcoming(e)).reverse();
  const shown = showPast ? past : upcoming;

  const renderItem = ({ item }) => {
    const mine = REG_STATUS[myStatus[String(item.id)]];
    const spots = item.max_volunteers ? `${item.attending_volunteers || 0} / ${item.max_volunteers} volunteers` : null;
    return (
      <Pressable style={styles.card} onPress={() => navigation.navigate('EventDetail', { eventId: item.id })}>
        <View style={styles.rowBetween}>
          <Text style={styles.date}>{formatDate(item.event_date)}</Text>
          {mine ? (
            <View style={[styles.badge, { backgroundColor: mine.bg }]}>
              <Text style={[styles.badgeText, { color: mine.color }]}>{mine.label}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.cardTitle}>{item.title}</Text>
        {item.location ? <Text style={styles.meta}>{item.location}</Text> : null}
        {spots ? <Text style={styles.meta}>{spots}</Text> : null}
        {item.requirements && item.requirements.length ? (
          <View style={styles.chips}>
            {item.requirements.map((r) => (
              <View key={r.skill} style={styles.chip}>
                <Text style={styles.chipText}>{skillLabel(r.skill)} × {r.slots}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Events</Text>
        <Pressable onPress={() => navigation.navigate('MyAssignments')}>
          <Text style={styles.link}>My events</Text>
        </Pressable>
      </View>

      <View style={styles.toggle}>
        {[
          [false, `Upcoming (${upcoming.length})`],
          [true, `Past (${past.length})`],
        ].map(([value, label]) => (
          <Pressable key={label} style={[styles.toggleItem, showPast === value && styles.toggleActive]} onPress={() => setShowPast(value)}>
            <Text style={[styles.toggleText, showPast === value && styles.toggleTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {loading && !refreshing ? (
        <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>
      ) : error ? (
        <View style={styles.centered}><Text style={styles.errorText}>{error}</Text></View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListEmptyComponent={<Text style={styles.emptyText}>{showPast ? 'No past events.' : 'No upcoming events right now.'}</Text>}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 10 },
  title: { fontSize: 28, fontWeight: '700', color: colors.text },
  link: { color: colors.primary, fontWeight: '700' },
  toggle: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 10, backgroundColor: colors.border, borderRadius: 10, padding: 3 },
  toggleItem: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  toggleActive: { backgroundColor: '#fff' },
  toggleText: { color: colors.muted, fontWeight: '600' },
  toggleTextActive: { color: colors.text },
  listContent: { padding: 20, paddingTop: 6, paddingBottom: 30 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 4, marginBottom: 4 },
  meta: { color: colors.muted, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { backgroundColor: '#eff6ff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: colors.error, fontWeight: '600', textAlign: 'center' },
  emptyText: { color: colors.muted, textAlign: 'center', marginTop: 24 },
});
