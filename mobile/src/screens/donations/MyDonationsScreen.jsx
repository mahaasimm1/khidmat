import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { listMyDonations } from '../../api/donations';
import { formatDate, rs, STATUS, TYPE_LABELS } from '../../components/format';

export default function MyDonationsScreen({ navigation }) {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDonations = useCallback(async () => {
    setError('');
    try {
      const data = await listMyDonations();
      setDonations(data.donations || []);
    } catch (err) {
      setError(err.message || 'Unable to load donations.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload whenever the screen is shown (e.g. after donating or cancelling).
  useFocusEffect(
    useCallback(() => {
      loadDonations();
    }, [loadDonations])
  );

  const total = donations.reduce((s, d) => s + Number(d.amount || 0), 0);

  const renderItem = ({ item }) => {
    const status = STATUS[item.status] || STATUS.pending;
    return (
      <Pressable style={styles.card} onPress={() => navigation.navigate('DonationTracking', { donationId: item.id })}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle} numberOfLines={1}>{item.cause_title || 'Cause'}</Text>
          <View style={[styles.badge, { backgroundColor: status.bg }]}>
            <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>
        <Text style={styles.cardAmount}>{rs(item.amount)}</Text>
        <View style={styles.rowBetween}>
          <Text style={styles.cardMeta}>{TYPE_LABELS[item.type] || 'General'} · {formatDate(item.created_at)}</Text>
          <Text style={styles.trackLink}>Track ›</Text>
        </View>
      </Pressable>
    );
  };

  const header = (
    <View>
      <View style={styles.summary}>
        <Text style={styles.summaryLabel}>Total donated</Text>
        <Text style={styles.summaryValue}>{rs(total)}</Text>
        <Text style={styles.summaryMeta}>{donations.length} donation{donations.length === 1 ? '' : 's'}</Text>
      </View>
      <Pressable style={styles.recurringButton} onPress={() => navigation.navigate('RecurringDonations')}>
        <Text style={styles.recurringText}>Monthly donations</Text>
        <Text style={styles.recurringArrow}>›</Text>
      </Pressable>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Donations</Text>
        <Pressable onPress={() => navigation.navigate('Home')}>
          <Text style={styles.link}>Home</Text>
        </Pressable>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centered}><ActivityIndicator color="#1d4ed8" /></View>
      ) : error ? (
        <View style={styles.centered}><Text style={styles.errorText}>{error}</Text></View>
      ) : (
        <FlatList
          data={donations}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ListEmptyComponent={<Text style={styles.emptyText}>No donations yet.</Text>}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDonations(); }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 48, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '700', color: '#0f172a' },
  link: { color: '#1d4ed8', fontWeight: '700' },
  listContent: { padding: 20, paddingBottom: 40 },
  summary: { backgroundColor: '#0f172a', borderRadius: 14, padding: 16, marginBottom: 12 },
  summaryLabel: { color: '#cbd5e1', fontSize: 13 },
  summaryValue: { color: '#fff', fontSize: 26, fontWeight: '700', marginVertical: 4 },
  summaryMeta: { color: '#94a3b8', fontSize: 13 },
  recurringButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  recurringText: { fontWeight: '700', color: '#0f172a', fontSize: 15 },
  recurringArrow: { color: '#1d4ed8', fontSize: 22, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: '#0f172a' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  cardAmount: { fontSize: 22, fontWeight: '700', color: '#1d4ed8', marginVertical: 6 },
  cardMeta: { color: '#475569' },
  trackLink: { color: '#1d4ed8', fontWeight: '700' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorText: { color: '#b91c1c', fontWeight: '600', textAlign: 'center' },
  emptyText: { color: '#475569', textAlign: 'center', marginTop: 24 },
});
