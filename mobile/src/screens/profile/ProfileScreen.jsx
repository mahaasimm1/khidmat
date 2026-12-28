import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { getMyVolunteerProfile } from '../../api/volunteers';
import { colors, skillLabel } from '../../components/people';

function Row({ label, onPress }) {
  return (
    <Pressable style={styles.row} onPress={onPress}>
      <Text style={styles.rowText}>{label}</Text>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

export default function ProfileScreen({ navigation }) {
  const { user, logout } = useAuth();
  const [volunteer, setVolunteer] = useState(null);

  useFocusEffect(
    useCallback(() => {
      getMyVolunteerProfile()
        .then((d) => setVolunteer(d.profile || null))
        .catch(() => setVolunteer(null));
    }, [])
  );

  const handleLogout = () => {
    Alert.alert('Log out?', '', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout().catch(() => {}) },
    ]);
  };

  const initials = String(user?.name || '?')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const city = (volunteer && volunteer.city) || user?.city;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.meta}>{user?.email}</Text>
        {user?.phone ? <Text style={styles.meta}>{user.phone}</Text> : null}
        {city ? <Text style={styles.meta}>{city}</Text> : null}
      </View>

      <Text style={styles.sectionTitle}>Volunteering</Text>
      {volunteer ? (
        <View style={styles.card}>
          <Text style={styles.label}>Your skills</Text>
          <View style={styles.chips}>
            {(volunteer.skills || []).map((s) => (
              <View key={s} style={styles.chip}><Text style={styles.chipText}>{skillLabel(s)}</Text></View>
            ))}
          </View>
          {volunteer.availability ? <Text style={styles.meta}>Available: {volunteer.availability}</Text> : null}
          <Pressable onPress={() => navigation.navigate('VolunteerProfile')}>
            <Text style={styles.link}>Edit volunteer profile</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable style={styles.cta} onPress={() => navigation.navigate('VolunteerProfile')}>
          <Text style={styles.ctaTitle}>Become a volunteer</Text>
          <Text style={styles.ctaText}>Tell us your skills and help at Khidmat events.</Text>
        </Pressable>
      )}
      <View style={styles.list}>
        <Row label="My volunteering" onPress={() => navigation.navigate('MyAssignments')} />
      </View>

      <Text style={styles.sectionTitle}>Giving</Text>
      <View style={styles.list}>
        <Row label="My donations" onPress={() => navigation.navigate('MyDonations')} />
        <Row label="Monthly donations" onPress={() => navigation.navigate('RecurringDonations')} />
      </View>

      <Pressable style={styles.logout} onPress={handleLogout}>
        <Text style={styles.logoutText}>Log out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
  headerCard: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  name: { fontSize: 22, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted, marginTop: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1, marginTop: 24, marginBottom: 8 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  label: { fontWeight: '700', color: colors.text, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  chip: { backgroundColor: '#eff6ff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  link: { color: colors.primary, fontWeight: '700', marginTop: 10 },
  cta: { backgroundColor: '#166534', borderRadius: 14, padding: 16, marginBottom: 10 },
  ctaTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
  ctaText: { color: '#dcfce7', marginTop: 4 },
  list: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  rowText: { fontWeight: '600', color: colors.text, fontSize: 15 },
  arrow: { color: colors.primary, fontSize: 20, fontWeight: '700' },
  logout: { marginTop: 28, backgroundColor: colors.border, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutText: { color: colors.error, fontWeight: '700', fontSize: 16 },
});
