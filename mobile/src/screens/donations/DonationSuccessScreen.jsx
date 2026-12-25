import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`;
const TYPE_LABELS = { general: 'General', zakat: 'Zakat', sadaqah: 'Sadaqah' };

export default function DonationSuccessScreen({ route, navigation }) {
  const { donations = [], allocations = [], recurring, type, amount, causeTitle } = route.params || {};
  const split = allocations.length > 1;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.badge}>Donation recorded</Text>
      <Text style={styles.title}>JazakAllah for your support.</Text>
      <Text style={styles.summary}>
        {TYPE_LABELS[type] || 'General'} donation of {rs(amount)}{' '}
        {causeTitle === 'Where most needed' ? 'where it is most needed' : `to ${causeTitle || 'this cause'}`}.
      </Text>

      {split ? (
        <View style={styles.box}>
          <Text style={styles.boxTitle}>Shared between {allocations.length} causes</Text>
          {allocations.map((a) => (
            <View key={String(a.cause_id)} style={styles.row}>
              <Text style={styles.rowCause} numberOfLines={1}>{a.cause_title}</Text>
              <Text style={styles.rowAmount}>{rs(a.amount)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {recurring ? (
        <View style={styles.box}>
          <Text style={styles.boxTitle}>Monthly donation set up</Text>
          <Text style={styles.meta}>
            {rs(recurring.amount)} every month{recurring.next_charge_date ? `, next on ${recurring.next_charge_date}` : ''}.
          </Text>
        </View>
      ) : null}

      <View style={styles.box}>
        <Text style={styles.boxTitle}>What happens next</Text>
        <Text style={styles.meta}>1. Status is pending until the NGO confirms the money is received.</Text>
        <Text style={styles.meta}>2. You'll be notified when it's received.</Text>
        <Text style={styles.meta}>3. You can track how it is spent from My Donations.</Text>
      </View>

      <Pressable style={styles.primaryButton} onPress={() => navigation.navigate('MyDonations')}>
        <Text style={styles.primaryButtonText}>View My Donations</Text>
      </Pressable>
      <Pressable style={styles.secondaryButton} onPress={() => navigation.navigate('Home')}>
        <Text style={styles.secondaryButtonText}>Back to causes</Text>
      </Pressable>
      {donations.length ? <Text style={styles.ref}>Reference: #{donations.map((d) => d.id).join(', #')}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 28, paddingTop: 72 },
  badge: { fontSize: 12, textTransform: 'uppercase', color: '#166534', letterSpacing: 1, fontWeight: '700', marginBottom: 12 },
  title: { fontSize: 28, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  summary: { fontSize: 17, color: '#334155', marginBottom: 18, lineHeight: 24 },
  box: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  boxTitle: { fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  rowCause: { flex: 1, color: '#334155', marginRight: 12 },
  rowAmount: { fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 14, color: '#475569', marginBottom: 6, lineHeight: 20 },
  primaryButton: { backgroundColor: '#1d4ed8', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 14 },
  primaryButtonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondaryButton: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  secondaryButtonText: { color: '#0f172a', fontWeight: '600', fontSize: 16 },
  ref: { fontSize: 12, color: '#94a3b8', textAlign: 'center', marginTop: 16 },
});
