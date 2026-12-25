import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { cancelRecurring, listMyRecurring } from '../../api/donations';
import { formatDate, rs, TYPE_LABELS } from '../../components/format';

// The donor's monthly donations, with cancel.
export default function RecurringDonationsScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState(null); // asking "are you sure?" for this one
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await listMyRecurring();
      // Active first, then cancelled
      setItems([...(data.recurring || [])].sort((a, b) => Number(b.active) - Number(a.active)));
    } catch (err) {
      setError(err.message || 'Could not load your monthly donations.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const doCancel = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await cancelRecurring(id);
      setConfirmId(null);
      await load();
    } catch (err) {
      setError(err.message || 'Could not cancel. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }) => (
    <View style={[styles.card, !item.active && styles.cardInactive]}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle} numberOfLines={1}>{item.cause_title || 'Where most needed'}</Text>
        <Text style={[styles.pill, item.active ? styles.pillActive : styles.pillInactive]}>
          {item.active ? 'Active' : 'Cancelled'}
        </Text>
      </View>
      <Text style={styles.amount}>{rs(item.amount)} <Text style={styles.per}>/ month</Text></Text>
      <Text style={styles.meta}>
        {TYPE_LABELS[item.type] || 'General'}
        {item.active && item.next_charge_date ? ` · Next on ${formatDate(item.next_charge_date)}` : ''}
      </Text>

      {item.active ? (
        confirmId === item.id ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>Stop this monthly donation? Past donations are not affected.</Text>
            <View style={styles.confirmRow}>
              <Pressable style={[styles.dangerButton, busyId === item.id && styles.disabled]} disabled={busyId === item.id} onPress={() => doCancel(item.id)}>
                <Text style={styles.dangerButtonText}>{busyId === item.id ? 'Cancelling…' : 'Yes, stop it'}</Text>
              </Pressable>
              <Pressable style={styles.ghostButton} onPress={() => setConfirmId(null)}>
                <Text style={styles.ghostButtonText}>Keep it</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setConfirmId(item.id)} hitSlop={8}>
            <Text style={styles.cancelLink}>Cancel monthly donation</Text>
          </Pressable>
        )
      ) : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>Monthly donations</Text>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {loading ? (
        <View style={styles.centered}><ActivityIndicator color="#1d4ed8" /></View>
      ) : items.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>You have no monthly donations.</Text>
          <Text style={styles.emptyHint}>Turn on "Repeat every month" when you donate.</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 8 },
  back: { color: '#1d4ed8', fontSize: 16, fontWeight: '600', marginBottom: 12 },
  title: { fontSize: 28, fontWeight: '700', color: '#0f172a' },
  listContent: { padding: 20, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  cardInactive: { opacity: 0.6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: '#0f172a' },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  pillActive: { backgroundColor: '#dcfce7', color: '#166534' },
  pillInactive: { backgroundColor: '#e2e8f0', color: '#475569' },
  amount: { fontSize: 22, fontWeight: '700', color: '#1d4ed8', marginTop: 8 },
  per: { fontSize: 14, fontWeight: '500', color: '#64748b' },
  meta: { color: '#475569', marginTop: 4 },
  cancelLink: { color: '#b91c1c', fontWeight: '600', marginTop: 12 },
  confirmBox: { marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: '#fef2f2' },
  confirmText: { color: '#7f1d1d', marginBottom: 10, lineHeight: 20 },
  confirmRow: { flexDirection: 'row', gap: 10 },
  dangerButton: { backgroundColor: '#b91c1c', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
  dangerButtonText: { color: '#fff', fontWeight: '700' },
  ghostButton: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff' },
  ghostButtonText: { color: '#0f172a', fontWeight: '600' },
  disabled: { opacity: 0.6 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyText: { color: '#0f172a', fontWeight: '600', marginBottom: 6 },
  emptyHint: { color: '#64748b' },
  errorText: { color: '#b91c1c', paddingHorizontal: 20, marginTop: 8 },
});
