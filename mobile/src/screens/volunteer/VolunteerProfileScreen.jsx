// "Become a volunteer" / edit volunteer profile: skills, availability, city.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { getMyVolunteerProfile, saveMyVolunteerProfile } from '../../api/volunteers';
import { colors, SKILLS } from '../../components/people';

export default function VolunteerProfileScreen({ navigation }) {
  const { user } = useAuth();
  const [skills, setSkills] = useState([]);
  const [availability, setAvailability] = useState('');
  const [city, setCity] = useState(user?.city || '');
  const [isNew, setIsNew] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyVolunteerProfile()
      .then(({ profile }) => {
        if (profile) {
          setIsNew(false);
          setSkills(profile.skills || []);
          setAvailability(profile.availability || '');
          if (profile.city) setCity(profile.city);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggle = (value) =>
    setSkills((current) => (current.includes(value) ? current.filter((s) => s !== value) : [...current, value]));

  const handleSave = async () => {
    if (skills.length === 0) {
      Alert.alert('Pick at least one skill', 'Choose "General help" if you are happy to do anything.');
      return;
    }
    setSaving(true);
    try {
      await saveMyVolunteerProfile({ skills, availability: availability.trim(), city: city.trim() });
      Alert.alert(isNew ? 'Welcome, volunteer!' : 'Saved', isNew ? 'You can now apply to events.' : 'Your volunteer profile is updated.');
      navigation.goBack();
    } catch (err) {
      Alert.alert('Could not save', err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>{isNew ? 'Become a volunteer' : 'Volunteer profile'}</Text>
        <Text style={styles.subtitle}>The NGO matches volunteers to events by these skills.</Text>

        <Text style={styles.label}>Your skills</Text>
        <View style={styles.chips}>
          {SKILLS.map((s) => {
            const on = skills.includes(s.value);
            return (
              <Pressable key={s.value} onPress={() => toggle(s.value)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{on ? '✓ ' : ''}{s.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>When are you available?</Text>
        <TextInput
          value={availability}
          onChangeText={setAvailability}
          placeholder="e.g. Weekends, weekday evenings"
          style={styles.input}
          maxLength={200}
        />

        <Text style={styles.label}>City</Text>
        <TextInput value={city} onChangeText={setCity} placeholder="e.g. Karachi" style={styles.input} />

        <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={handleSave} disabled={saving}>
          <Text style={styles.primaryText}>{saving ? 'Saving…' : isNew ? 'Join as volunteer' : 'Save'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
  back: { color: colors.primary, fontWeight: '700', fontSize: 16, marginBottom: 16 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  subtitle: { color: colors.muted, marginTop: 4, marginBottom: 20 },
  label: { fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#fff' },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, backgroundColor: '#fff' },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 28 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  disabled: { opacity: 0.6 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
});
