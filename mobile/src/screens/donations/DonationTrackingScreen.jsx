import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getDonationTracking } from '../../api/donations';
import { formatDate, rs, STATUS, TYPE_LABELS } from '../../components/format';

// "Where did my money go?" for one donation.
// route.params: { donationId }
export default function DonationTrackingScreen({ route, navigation }) {
  const { donationId } = route.params || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await getDonationTracking(donationId));
    } catch (err) {
      setError(err.message || 'Could not load this donation.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [donationId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1d4ed8" />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error || 'Donation not found.'}</Text>
        <Pressable style={styles.secondaryButton} onPress={() => navigation.goBack()}>
          <Text style={styles.secondaryButtonText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const { donation, utilizations = [], summary, steps = [] } = data;
  const status = STATUS[donation.status] || STATUS.pending;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
        <Text style={styles.back}>‹ My Donations</Text>
      </Pressable>

      <Text style={styles.kicker}>Track donation #{donation.id}</Text>
      <Text style={styles.title}>{donation.cause_title || 'Cause'}</Text>
      <View style={styles.row}>
        <Text style={styles.amount}>{rs(donation.amount)}</Text>
        <View style={[styles.badge, { backgroundColor: status.bg }]}>
          <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>
      <Text style={styles.meta}>
        {TYPE_LABELS[donation.type] || 'General'} · {formatDate(donation.created_at)}
      </Text>

      {/* Progress */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>How much has been used</Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${summary.percent_utilized}%` }]} />
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.progressText}>{rs(summary.utilized)} used</Text>
          <Text style={styles.progressText}>{rs(summary.remaining)} left</Text>
        </View>
      </View>

      {/* Timeline */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Progress</Text>
        {steps.map((s, i) => (
          <View key={s.status} style={styles.step}>
            <View style={styles.stepMarkerCol}>
              <View style={[styles.dot, s.done ? styles.dotDone : styles.dotTodo]}>
                {s.done ? <Text style={styles.dotTick}>✓</Text> : null}
              </View>
              {i < steps.length - 1 ? <View style={[styles.line, s.done && steps[i + 1].done && styles.lineDone]} /> : null}
            </View>
            <View style={styles.stepBody}>
              <Text style={[styles.stepLabel, !s.done && styles.stepLabelTodo]}>{s.label}</Text>
              {s.at ? <Text style={styles.stepAt}>{formatDate(s.at)}</Text> : null}
            </View>
          </View>
        ))}
      </View>

      {/* Spending */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Where it was spent</Text>
        {utilizations.length === 0 ? (
          <Text style={styles.empty}>
            {donation.status === 'pending'
              ? 'Nothing yet. Spending is shown here once the NGO has received your donation and uses it.'
              : 'Nothing spent yet. You will be notified when the NGO uses your donation.'}
          </Text>
        ) : (
          utilizations.map((u) => (
            <View key={String(u.id)} style={styles.spend}>
              <View style={styles.rowBetween}>
                <Text style={styles.spendTitle} numberOfLines={2}>{u.purpose || u.description}</Text>
                <Text style={styles.spendAmount}>{rs(u.amount)}</Text>
              </View>
              <Text style={styles.spendMeta}>
                {[u.vendor_name, formatDate(u.date)].filter(Boolean).join(' · ')}
              </Text>
              {u.proof_url ? (
                <Pressable onPress={() => Linking.openURL(u.proof_url)}>
                  <Text style={styles.link}>View receipt</Text>
                </Pressable>
              ) : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 20, paddingTop: 56, paddingBottom: 40 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f8fafc' },
  back: { color: '#1d4ed8', fontSize: 16, fontWeight: '600', marginBottom: 16 },
  kicker: { fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: '#475569', marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  amount: { fontSize: 24, fontWeight: '700', color: '#1d4ed8' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  meta: { color: '#475569', marginTop: 6, marginBottom: 8 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginTop: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  cardTitle: { fontWeight: '700', color: '#0f172a', marginBottom: 12, fontSize: 15 },
  progressTrack: { height: 10, borderRadius: 999, backgroundColor: '#e2e8f0', overflow: 'hidden', marginBottom: 8 },
  progressFill: { height: 10, backgroundColor: '#16a34a' },
  progressText: { color: '#475569', fontSize: 13 },
  step: { flexDirection: 'row' },
  stepMarkerCol: { alignItems: 'center', width: 26 },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: '#16a34a' },
  dotTodo: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#cbd5e1' },
  dotTick: { color: '#fff', fontSize: 12, fontWeight: '700' },
  line: { width: 2, flex: 1, minHeight: 18, backgroundColor: '#e2e8f0' },
  lineDone: { backgroundColor: '#16a34a' },
  stepBody: { flex: 1, paddingLeft: 10, paddingBottom: 16 },
  stepLabel: { color: '#0f172a', fontWeight: '600' },
  stepLabelTodo: { color: '#94a3b8', fontWeight: '500' },
  stepAt: { color: '#64748b', fontSize: 12, marginTop: 2 },
  empty: { color: '#64748b', lineHeight: 20 },
  spend: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  spendTitle: { flex: 1, color: '#0f172a', fontWeight: '600' },
  spendAmount: { color: '#0f172a', fontWeight: '700' },
  spendMeta: { color: '#64748b', fontSize: 12, marginTop: 4 },
  link: { color: '#1d4ed8', fontWeight: '600', marginTop: 6 },
  errorText: { color: '#b91c1c', fontSize: 16, marginBottom: 16, textAlign: 'center' },
  secondaryButton: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24 },
  secondaryButtonText: { color: '#0f172a', fontWeight: '600' },
});
