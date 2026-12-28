// Shared display helpers for events / volunteer / notification screens.
// The same fixed skill list as the backend (volunteers.repository.js SKILLS).
export const SKILLS = [
  { value: 'medical', label: 'Medical' },
  { value: 'logistics', label: 'Logistics' },
  { value: 'teaching', label: 'Teaching' },
  { value: 'cooking', label: 'Cooking' },
  { value: 'driving', label: 'Driving' },
  { value: 'fundraising', label: 'Fundraising' },
  { value: 'it', label: 'IT' },
  { value: 'photography', label: 'Photography' },
  { value: 'general', label: 'General help' },
];
const SKILL_LABEL = Object.fromEntries(SKILLS.map((s) => [s.value, s.label]));
export const skillLabel = (s) => SKILL_LABEL[s] || s;

export const REG_STATUS = {
  registered: { label: 'Applied', color: '#92400e', bg: '#fef3c7' },
  confirmed: { label: 'Confirmed', color: '#166534', bg: '#dcfce7' },
  attended: { label: 'Attended', color: '#1e40af', bg: '#dbeafe' },
  cancelled: { label: 'Withdrawn', color: '#475569', bg: '#e2e8f0' },
};

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const isUpcoming = (ev) => !['cancelled', 'completed'].includes(ev.status) && String(ev.event_date) >= todayIso();

export function timeAgo(value) {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return '';
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export const colors = {
  bg: '#f8fafc',
  text: '#0f172a',
  muted: '#475569',
  border: '#e2e8f0',
  primary: '#1d4ed8',
  error: '#b91c1c',
};
