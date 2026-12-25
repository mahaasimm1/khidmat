// Shared display helpers for money screens.
export const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`;

export const TYPE_LABELS = { general: 'General', zakat: 'Zakat', sadaqah: 'Sadaqah' };

export const STATUS = {
  pending: { label: 'Pending', color: '#92400e', bg: '#fef3c7' },
  received: { label: 'Received', color: '#1e40af', bg: '#dbeafe' },
  utilized: { label: 'Fully used', color: '#166534', bg: '#dcfce7' },
};

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
