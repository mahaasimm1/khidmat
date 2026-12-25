import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { createDonation, previewDonation } from '../../api/donations';

// Donation types the NGO database uses.
const TYPES = [
  { key: 'general', label: 'General', hint: 'Regular donation' },
  { key: 'zakat', label: 'Zakat', hint: 'Only zakat-eligible causes' },
  { key: 'sadaqah', label: 'Sadaqah', hint: 'Voluntary charity' },
];
const QUICK_AMOUNTS = [1000, 2500, 5000, 10000];

const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`;

// Which types a cause takes ("Both" = all, "Regular Donation" = no zakat, "Zakat" = zakat only).
// No cause = "where most needed": every type is possible.
function allowedTypes(cause) {
  if (!cause) return TYPES.map((t) => t.key);
  return TYPES.map((t) => t.key).filter((k) => (k === 'zakat' ? cause.zakat_eligible : cause.accepts_general !== false));
}

// route.params: { cause?: {...} }  or the older { causeId, causeTitle }.
// No cause = "where most needed".
export default function DonationScreen({ route, navigation }) {
  const params = route.params || {};
  const cause = params.cause || (params.causeId ? { id: params.causeId, title: params.causeTitle, zakat_eligible: true } : null);
  const whereMostNeeded = !cause;
  const types = useMemo(() => allowedTypes(cause), [cause]);

  const [type, setType] = useState(types[0] || 'general');
  const [amount, setAmount] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState({ loading: false, allocations: null, error: '' });

  const parsedAmount = useMemo(() => {
    const n = Number(String(amount).replace(/,/g, ''));
    return amount.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
  }, [amount]);

  const payload = useMemo(
    () => ({
      ...(cause ? { cause_id: cause.id } : {}),
      amount: parsedAmount,
      type,
      recurring,
    }),
    [cause, parsedAmount, type, recurring]
  );

  // "Where most needed": show how the money would be split, before the donor confirms.
  useEffect(() => {
    if (!whereMostNeeded || !parsedAmount) {
      setPreview({ loading: false, allocations: null, error: '' });
      return undefined;
    }
    let cancelled = false;
    setPreview((p) => ({ ...p, loading: true, error: '' }));
    const timer = setTimeout(async () => {
      try {
        const data = await previewDonation(payload);
        if (!cancelled) setPreview({ loading: false, allocations: data.allocations || [], error: '' });
      } catch (err) {
        if (!cancelled) setPreview({ loading: false, allocations: null, error: err.message || 'Could not work out the split.' });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [whereMostNeeded, parsedAmount, payload]);

  const handleSubmit = async () => {
    if (submitting) return;
    if (!parsedAmount) {
      setError('Please enter an amount greater than 0.');
      return;
    }
    if (whereMostNeeded && preview.error) {
      setError(preview.error);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const response = await createDonation(payload);
      navigation.replace('DonationSuccess', {
        donations: response.donations || (response.donation ? [response.donation] : []),
        allocations: response.allocations || [],
        recurring: response.recurring || null,
        type,
        amount: parsedAmount,
        causeTitle: cause ? cause.title : 'Where most needed',
      });
    } catch (err) {
      Alert.alert('Donation failed', err.message || 'The donation could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>

        <Text style={styles.kicker}>{whereMostNeeded ? 'Smart allocation' : 'Donate to'}</Text>
        <Text style={styles.title}>{cause ? cause.title : 'Where most needed'}</Text>
        {whereMostNeeded ? (
          <Text style={styles.subtitle}>
            Your donation is shared between active causes, by how urgent they are and how much they still need.
          </Text>
        ) : null}

        {/* Donation type */}
        <Text style={styles.label}>Donation type</Text>
        <View style={styles.typeRow}>
          {TYPES.map((t) => {
            const enabled = types.includes(t.key);
            const selected = type === t.key;
            return (
              <Pressable
                key={t.key}
                disabled={!enabled}
                onPress={() => setType(t.key)}
                style={[styles.typeChip, selected && styles.typeChipSelected, !enabled && styles.typeChipDisabled]}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled: !enabled }}
              >
                <Text style={[styles.typeLabel, selected && styles.typeLabelSelected, !enabled && styles.typeLabelDisabled]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.hint}>
          {cause && !cause.zakat_eligible
            ? 'This cause does not accept zakat.'
            : cause && cause.accepts_general === false
              ? 'This cause accepts zakat only.'
              : TYPES.find((t) => t.key === type)?.hint}
        </Text>

        {/* Amount */}
        <Text style={styles.label}>Amount (Rs)</Text>
        <TextInput
          value={amount}
          onChangeText={(v) => {
            setAmount(v);
            if (error) setError('');
          }}
          keyboardType="decimal-pad"
          placeholder="5,000"
          placeholderTextColor="#94a3b8"
          style={[styles.input, error ? styles.inputError : null]}
        />
        <View style={styles.quickRow}>
          {QUICK_AMOUNTS.map((q) => (
            <Pressable key={q} style={styles.quickChip} onPress={() => setAmount(String(q))}>
              <Text style={styles.quickText}>{q.toLocaleString('en-PK')}</Text>
            </Pressable>
          ))}
        </View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* Monthly */}
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Repeat every month</Text>
            <Text style={styles.hint}>You can cancel any time from My Donations.</Text>
          </View>
          <Switch value={recurring} onValueChange={setRecurring} />
        </View>

        {/* Split preview */}
        {whereMostNeeded && parsedAmount ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle}>How {rs(parsedAmount)} will be shared</Text>
            {preview.loading ? (
              <ActivityIndicator color="#1d4ed8" style={{ marginVertical: 8 }} />
            ) : preview.error ? (
              <Text style={styles.errorText}>{preview.error}</Text>
            ) : (
              (preview.allocations || []).map((a) => (
                <View key={String(a.cause_id)} style={styles.previewRow}>
                  <Text style={styles.previewCause} numberOfLines={1}>{a.cause_title}</Text>
                  <Text style={styles.previewAmount}>{rs(a.amount)}</Text>
                </View>
              ))
            )}
          </View>
        ) : null}

        <Text style={styles.note}>
          Your donation is saved as pending. The NGO confirms it once the money is received, and you can then track how it is used.
        </Text>

        <Pressable
          style={[styles.primaryButton, (submitting || !parsedAmount) && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          <Text style={styles.primaryButtonText}>
            {submitting
              ? 'Submitting…'
              : parsedAmount
                ? `Donate ${rs(parsedAmount)}${recurring ? ' monthly' : ''}`
                : 'Enter an amount'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 24, paddingTop: 56, paddingBottom: 40 },
  back: { color: '#1d4ed8', fontSize: 16, fontWeight: '600', marginBottom: 16 },
  kicker: { fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: '#475569', marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '700', color: '#0f172a', marginBottom: 6 },
  subtitle: { fontSize: 14, color: '#475569', lineHeight: 20, marginBottom: 8 },
  label: { fontSize: 14, color: '#0f172a', fontWeight: '600', marginTop: 20, marginBottom: 8 },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  typeChipSelected: { backgroundColor: '#1d4ed8', borderColor: '#1d4ed8' },
  typeChipDisabled: { backgroundColor: '#f1f5f9', borderColor: '#e2e8f0' },
  typeLabel: { fontWeight: '600', color: '#0f172a' },
  typeLabelSelected: { color: '#fff' },
  typeLabelDisabled: { color: '#94a3b8' },
  hint: { fontSize: 12, color: '#64748b', marginTop: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#fff',
    fontSize: 18,
    color: '#0f172a',
  },
  inputError: { borderColor: '#dc2626' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  quickChip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#e2e8f0' },
  quickText: { color: '#0f172a', fontWeight: '600', fontSize: 13 },
  errorText: { color: '#dc2626', fontSize: 13, marginTop: 8 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  switchLabel: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  previewBox: { marginTop: 20, padding: 14, backgroundColor: '#eff6ff', borderRadius: 12 },
  previewTitle: { fontWeight: '700', color: '#1e3a8a', marginBottom: 8 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  previewCause: { flex: 1, color: '#0f172a', marginRight: 12 },
  previewAmount: { fontWeight: '700', color: '#0f172a' },
  note: { fontSize: 12, color: '#64748b', marginTop: 20, lineHeight: 18 },
  primaryButton: { backgroundColor: '#1d4ed8', borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  buttonDisabled: { opacity: 0.6 },
  primaryButtonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
