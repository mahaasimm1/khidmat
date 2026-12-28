// Fake events, volunteer profile and notifications for EXPO_PUBLIC_DEMO_MODE=true.
const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export const DEMO_EVENTS = [
  {
    id: 1,
    title: 'Ramadan Food Drive',
    description: 'Packing and distributing ration bags to 300 families.',
    event_type: 'distribution',
    location: 'Community Centre, Karachi',
    event_date: inDays(1),
    status: 'upcoming',
    max_volunteers: 25,
    attending_volunteers: 8,
    requirements: [
      { skill: 'logistics', slots: 5 },
      { skill: 'driving', slots: 2 },
    ],
  },
  {
    id: 2,
    title: 'Free Medical Camp',
    description: 'Basic check-ups and medicines for a village near Thatta.',
    event_type: 'other',
    location: 'Thatta',
    event_date: inDays(9),
    status: 'upcoming',
    max_volunteers: 15,
    attending_volunteers: 3,
    requirements: [
      { skill: 'medical', slots: 4 },
      { skill: 'general', slots: 4 },
    ],
  },
];

let profile = null;
let registrations = [];
let notifications = [
  {
    id: 1,
    title: 'Welcome to Khidmat',
    body: 'Thank you for joining. Browse causes or volunteer at an event.',
    donation_id: null,
    event_id: null,
    cause_id: null,
    read_at: null,
    created_at: new Date().toISOString(),
  },
];

export const demoPeople = {
  events: () => ({ events: DEMO_EVENTS }),
  event: (id) => ({ event: DEMO_EVENTS.find((e) => String(e.id) === String(id)) || null }),
  profile: () => ({ profile }),
  saveProfile: (p) => {
    profile = { donor_id: 1, skills: p.skills, availability: p.availability || null, city: p.city || null };
    return { profile };
  },
  apply: (eventId, notes) => {
    if (registrations.some((r) => String(r.event_id) === String(eventId) && r.status !== 'cancelled')) {
      throw new Error('You have already registered for this event');
    }
    const r = { id: Date.now(), event_id: Number(eventId), donor_id: 1, status: 'registered', notes: notes || null };
    registrations = [r, ...registrations.filter((x) => String(x.event_id) !== String(eventId))];
    return { registration: r };
  },
  withdraw: (eventId) => {
    registrations = registrations.map((r) => (String(r.event_id) === String(eventId) ? { ...r, status: 'cancelled' } : r));
    return { registration: registrations.find((r) => String(r.event_id) === String(eventId)) };
  },
  assignments: () => ({
    assignments: registrations.map((r) => {
      const ev = DEMO_EVENTS.find((e) => e.id === r.event_id) || {};
      return { registration_id: r.id, event_id: r.event_id, title: ev.title, location: ev.location, event_date: ev.event_date, status: r.status };
    }),
  }),
  notifications: () => ({ notifications, unread_count: notifications.filter((n) => !n.read_at).length }),
  markRead: (id) => {
    notifications = notifications.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: new Date().toISOString() } : n));
    return { notification: notifications.find((n) => n.id === id) };
  },
  markAllRead: () => {
    const updated = notifications.filter((n) => !n.read_at).length;
    notifications = notifications.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() }));
    return { updated };
  },
};
