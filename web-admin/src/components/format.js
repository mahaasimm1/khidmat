export const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`

export const TYPE_LABELS = { general: 'General', zakat: 'Zakat', sadaqah: 'Sadaqah' }

export const STATUS_STYLES = {
  pending: { label: 'Pending', color: '#92400e', background: '#fef3c7' },
  received: { label: 'Received', color: '#1e40af', background: '#dbeafe' },
  utilized: { label: 'Fully used', color: '#166534', background: '#dcfce7' },
}

export function formatDate(value) {
  if (!value) return ''
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const today = () => new Date().toISOString().slice(0, 10)

// Shared inline styles (the admin site uses inline styles throughout)
export const th = { padding: 10, fontSize: 13, color: '#6b7280', textAlign: 'left' }
export const td = { padding: 10, fontSize: 14 }
export const table = { width: '100%', borderCollapse: 'collapse', background: '#fff' }
export const card = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 16 }
export const note = { color: '#6b7280', fontSize: 13 }
export const ok = { color: '#166534', background: '#dcfce7', padding: '8px 12px', borderRadius: 6 }
export const err = { color: '#b91c1c', background: '#fee2e2', padding: '8px 12px', borderRadius: 6 }
