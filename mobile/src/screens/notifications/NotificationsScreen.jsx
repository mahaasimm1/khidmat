// Newest first, unread in bold. Tapping marks it read and opens the related
// event or donation tracking screen.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../../api/notifications';
import { useNotifications } from '../../context/NotificationsContext';
import { colors, timeAgo } from '../../components/people';

export default function NotificationsScreen({ navigation }) {
  const { setUnreadCount } = useNotifications();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await listNotifications();
      setItems(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [setUnreadCount]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const applyLocalRead = (predicate) => {
    setItems((current) => {
      const next = current.map((n) => (predicate(n) && !n.read_at ? { ...n, read_at: new Date().toISOString() } : n));
      setUnreadCount(next.filter((n) => !n.read_at).length);
      return next;
    });
  };

  const open = (item) => {
    if (!item.read_at) {
      applyLocalRead((n) => n.id === item.id);
      markNotificationRead(item.id).catch(() => {});
    }
    if (item.event_id) navigation.navigate('EventDetail', { eventId: item.event_id });
    else if (item.donation_id) navigation.navigate('DonationTracking', { donationId: item.donation_id });
  };

  const readAll = async () => {
    applyLocalRead(() => true);
    try {
      await markAllNotificationsRead();
    } catch {
      load();
    }
  };

  const unread = items.filter((n) => !n.read_at).length;

  const renderItem = ({ item }) => {
    const isUnread = !item.read_at;
    const target = item.event_id ? 'View event ›' : item.donation_id ? 'Track donation ›' : null;
    return (
      <Pressable style={[styles.card, isUnread && styles.cardUnread]} onPress={() => open(item)}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            {isUnread ? <View style={styles.dot} /> : null}
            <Text style={[styles.cardTitle, isUnread && styles.bold]} numberOfLines={2}>{item.title}</Text>
          </View>
          <Text style={styles.time}>{timeAgo(item.created_at)}</Text>
        </View>
        <Text style={[styles.body, isUnread && styles.bodyUnread]}>{item.body}</Text>
        {target ? <Text style={styles.link}>{target}</Text> : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Notifications</Text>
        {unread > 0 ? (
          <Pressable onPress={readAll} hitSlop={8}>
            <Text style={styles.headerLink}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>
      {loading && !refreshing ? (
        <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>
      ) : error ? (
        <View style={styles.centered}><Text style={styles.errorText}>{error}</Text></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListEmptyComponent={<Text style={styles.emptyText}>No notifications yet.</Text>}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '700', color: colors.text },
  headerLink: { color: colors.primary, fontWeight: '700' },
  listContent: { padding: 20, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  cardUnread: { borderColor: '#bfdbfe', backgroundColor: '#f8fbff' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  cardTitle: { flex: 1, fontSize: 15, color: colors.text },
  bold: { fontWeight: '700' },
  time: { color: '#94a3b8', fontSize: 12 },
  body: { color: colors.muted, marginTop: 6, lineHeight: 20 },
  bodyUnread: { color: '#334155' },
  link: { color: colors.primary, fontWeight: '700', marginTop: 8 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: colors.error, fontWeight: '600', textAlign: 'center' },
  emptyText: { color: colors.muted, textAlign: 'center', marginTop: 24 },
});
