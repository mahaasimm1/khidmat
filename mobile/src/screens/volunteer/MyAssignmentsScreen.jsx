import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { listMyAssignments } from '../../api/volunteers';
import { formatDate } from '../../components/format';
import { colors, REG_STATUS } from '../../components/people';

export default function MyAssignmentsScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await listMyAssignments();
      setItems(data.assignments || []);
    } catch (err) {
      setError(err.message || 'Unable to load your events.');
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

  const renderItem = ({ item }) => {
    const s = REG_STATUS[item.status] || REG_STATUS.registered;
    return (
      <Pressable style={styles.card} onPress={() => navigation.navigate('EventDetail', { eventId: item.event_id })}>
        <View style={styles.rowBetween}>
          <Text style={styles.date}>{formatDate(item.event_date)}</Text>
          <View style={[styles.badge, { backgroundColor: s.bg }]}>
            <Text style={[styles.badgeText, { color: s.color }]}>{s.label}</Text>
          </View>
        </View>
        <Text style={styles.cardTitle}>{item.title || 'Event'}</Text>
        {item.location ? <Text style={styles.meta}>{item.location}</Text> : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>My volunteering</Text>
      </View>
      {loading && !refreshing ? (
        <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>
      ) : error ? (
        <View style={styles.centered}><Text style={styles.errorText}>{error}</Text></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.registration_id)}
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>You haven't applied to any events yet.</Text>
              <Pressable onPress={() => navigation.navigate('Events')}>
                <Text style={styles.link}>Browse events</Text>
              </Pressable>
            </View>
          }
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 8 },
  back: { color: colors.primary, fontWeight: '700', fontSize: 16, marginBottom: 12 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  listContent: { padding: 20, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 4 },
  meta: { color: colors.muted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: colors.error, fontWeight: '600', textAlign: 'center' },
  empty: { alignItems: 'center', marginTop: 30, gap: 10 },
  emptyText: { color: colors.muted, textAlign: 'center' },
  link: { color: colors.primary, fontWeight: '700' },
});
