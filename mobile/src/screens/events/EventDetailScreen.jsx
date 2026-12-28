// route.params: { eventId }
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { applyToEvent, getEvent, withdrawFromEvent } from '../../api/events';
import { getMyVolunteerProfile, listMyAssignments } from '../../api/volunteers';
import { formatDate } from '../../components/format';
import { colors, isUpcoming, REG_STATUS, skillLabel } from '../../components/people';

export default function EventDetailScreen({ route, navigation }) {
  const { eventId } = route.params || {};
  const [event, setEvent] = useState(null);
  const [mine, setMine] = useState(null); // my assignment for this event
  const [profile, setProfile] = useState(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [ev, as, pr] = await Promise.all([
        getEvent(eventId),
        listMyAssignments().catch(() => ({ assignments: [] })),
        getMyVolunteerProfile().catch(() => ({ profile: null })),
      ]);
      setEvent(ev.event || null);
      setMine((as.assignments || []).find((a) => String(a.event_id) === String(eventId)) || null);
      setProfile(pr.profile || null);
    } catch (err) {
      setError(err.message || 'Unable to load this event.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const doApply = async () => {
    setBusy(true);
    try {
      await applyToEvent(eventId, notes.trim() || undefined);
      setNotes('');
      Alert.alert('Thank you!', "You've applied. We'll notify you when the NGO confirms your place.");
      await load();
    } catch (err) {
      Alert.alert('Could not apply', err.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = () => {
    if (!profile || !profile.skills || profile.skills.length === 0) {
      Alert.alert('Add your skills?', 'Volunteers with skills listed are matched to events first.', [
        { text: 'Apply anyway', onPress: doApply },
        { text: 'Add skills', onPress: () => navigation.navigate('VolunteerProfile') },
      ]);
      return;
    }
    doApply();
  };

  const handleWithdraw = () => {
    Alert.alert('Withdraw?', 'You will no longer be listed for this event.', [
      { text: 'Keep my place', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await withdrawFromEvent(eventId);
            await load();
          } catch (err) {
            Alert.alert('Could not withdraw', err.message || 'Please try again.');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (error || !event) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error || 'Event not found.'}</Text>
        <Pressable style={styles.secondaryButton} onPress={() => navigation.goBack()}>
          <Text style={styles.secondaryText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const mySkills = new Set((profile && profile.skills) || []);
  const status = mine ? REG_STATUS[mine.status] : null;
  const active = mine && ['registered', 'confirmed'].includes(mine.status);
  const open = isUpcoming(event);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
        <Text style={styles.back}>‹ Back</Text>
      </Pressable>

      <Text style={styles.date}>{formatDate(event.event_date)}</Text>
      <Text style={styles.title}>{event.title}</Text>
      {event.location ? <Text style={styles.meta}>📍 {event.location}</Text> : null}
      {event.max_volunteers ? (
        <Text style={styles.meta}>👥 {event.attending_volunteers || 0} of {event.max_volunteers} volunteers confirmed</Text>
      ) : null}

      {status ? (
        <View style={[styles.statusBox, { backgroundColor: status.bg }]}>
          <Text style={[styles.statusText, { color: status.color }]}>
            {mine.status === 'registered' && 'You have applied. Waiting for the NGO to confirm.'}
            {mine.status === 'confirmed' && "You're confirmed for this event. JazakAllah!"}
            {mine.status === 'attended' && 'You attended this event. Thank you!'}
            {mine.status === 'cancelled' && 'You withdrew from this event.'}
          </Text>
        </View>
      ) : null}

      {event.description ? <Text style={styles.description}>{event.description}</Text> : null}

      {event.requirements && event.requirements.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Volunteers needed</Text>
          {event.requirements.map((r) => (
            <View key={r.skill} style={styles.reqRow}>
              <Text style={[styles.reqSkill, mySkills.has(r.skill) && styles.reqMine]}>
                {skillLabel(r.skill)}{mySkills.has(r.skill) ? '  ✓ your skill' : ''}
              </Text>
              <Text style={styles.reqSlots}>{r.slots} {r.slots === 1 ? 'person' : 'people'}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {open && !active ? (
        <View style={styles.section}>
          <Text style={styles.label}>Note for the organisers (optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. I can come after 2 pm"
            style={styles.input}
            multiline
            maxLength={500}
          />
          <Pressable style={[styles.primaryButton, busy && styles.disabled]} onPress={handleApply} disabled={busy}>
            <Text style={styles.primaryText}>{busy ? 'Sending…' : mine ? 'Apply again' : 'Volunteer for this event'}</Text>
          </Pressable>
        </View>
      ) : null}

      {open && active ? (
        <Pressable style={[styles.secondaryButton, busy && styles.disabled]} onPress={handleWithdraw} disabled={busy}>
          <Text style={styles.secondaryText}>Withdraw</Text>
        </Pressable>
      ) : null}

      {!open && !mine ? <Text style={styles.meta}>This event is no longer open for volunteers.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
  back: { color: colors.primary, fontWeight: '700', fontSize: 16, marginBottom: 16 },
  date: { color: colors.primary, fontWeight: '700' },
  title: { fontSize: 26, fontWeight: '700', color: colors.text, marginVertical: 6 },
  meta: { color: colors.muted, marginTop: 4 },
  statusBox: { borderRadius: 12, padding: 12, marginTop: 16 },
  statusText: { fontWeight: '700' },
  description: { color: '#334155', marginTop: 16, lineHeight: 21 },
  section: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginTop: 18, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  reqRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  reqSkill: { color: colors.text },
  reqMine: { color: '#166534', fontWeight: '700' },
  reqSlots: { color: colors.muted },
  label: { fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, minHeight: 60, textAlignVertical: 'top', backgroundColor: '#fff' },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 14 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondaryButton: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', marginTop: 18, backgroundColor: colors.border },
  secondaryText: { color: colors.text, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: colors.bg },
  errorText: { color: colors.error, fontWeight: '600', textAlign: 'center' },
});
