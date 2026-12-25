import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { listAllDonations, markReceived, runRecurring } from '../api/donations'
import { err, formatDate, note, ok, rs, STATUS_STYLES, table, td, th, TYPE_LABELS } from '../components/format'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'received', label: 'Received' },
  { key: 'utilized', label: 'Fully used' },
]

export default function Donations() {
  const [donations, setDonations] = useState([])
  const [filter, setFilter] = useState('pending')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [running, setRunning] = useState(false)

  async function refresh() {
    try {
      const data = await listAllDonations()
      setDonations(data.donations || [])
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const counts = useMemo(() => {
    const c = { all: donations.length, pending: 0, received: 0, utilized: 0 }
    for (const d of donations) c[d.status] = (c[d.status] || 0) + 1
    return c
  }, [donations])

  const shown = filter === 'all' ? donations : donations.filter((d) => d.status === filter)

  async function handleReceived(d) {
    if (!confirm(`Confirm that ${rs(d.amount)} from ${d.donor_name || 'this donor'} for "${d.cause_title}" has been received?\n\nThis adds it to the cause's raised amount.`)) return
    setBusyId(d.id)
    setError('')
    setMessage('')
    try {
      await markReceived(d.id)
      setMessage(`Donation #${d.id} marked as received.`)
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleRunRecurring() {
    if (!confirm('Create this month\'s donation for every monthly donation that is due?')) return
    setRunning(true)
    setError('')
    setMessage('')
    try {
      const r = await runRecurring()
      const failed = r.failed && r.failed.length ? ` ${r.failed.length} failed: ${r.failed.map((f) => `#${f.id} (${f.error})`).join(', ')}.` : ''
      setMessage(
        r.processed
          ? `Created ${r.processed} monthly donation${r.processed === 1 ? '' : 's'} (pending until received).${failed}`
          : `No monthly donations were due.${failed}`
      )
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Donations</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleRunRecurring} disabled={running}>{running ? 'Running…' : 'Run monthly donations'}</button>
          <button onClick={refresh}>Refresh</button>
        </div>
      </div>
      <p style={{ ...note, marginTop: 0 }}>
        App donations arrive as <b>pending</b>. Mark one <b>received</b> once the money is in the NGO's account. It then counts
        towards the cause's raised amount and can be used for expenses.
      </p>

      {message && <p style={ok}>{message}</p>}
      {error && <p style={err}>{error}</p>}

      <div style={{ display: 'flex', gap: 6, margin: '12px 0' }}>
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              border: '1px solid #d1d5db',
              background: filter === f.key ? '#1f2937' : '#fff',
              color: filter === f.key ? '#fff' : '#111827',
              cursor: 'pointer',
            }}
          >
            {f.label} ({counts[f.key] || 0})
          </button>
        ))}
      </div>

      <table style={table}>
        <thead>
          <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
            <th style={th}>#</th>
            <th style={th}>Donor</th>
            <th style={th}>Cause</th>
            <th style={th}>Amount</th>
            <th style={th}>Type</th>
            <th style={th}>Status</th>
            <th style={th}>Date</th>
            <th style={th}></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((d) => {
            const s = STATUS_STYLES[d.status] || STATUS_STYLES.pending
            return (
              <tr key={d.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                <td style={{ ...td, color: '#6b7280' }}>{d.id}</td>
                <td style={td}>{d.donor_name}</td>
                <td style={td}>{d.cause_title}</td>
                <td style={{ ...td, fontWeight: 600 }}>{rs(d.amount)}</td>
                <td style={td}>{TYPE_LABELS[d.type] || d.type}</td>
                <td style={td}>
                  <span style={{ ...s, padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600 }}>{s.label}</span>
                </td>
                <td style={td}>{formatDate(d.created_at)}</td>
                <td style={td}>
                  {d.status === 'pending' && (
                    <button onClick={() => handleReceived(d)} disabled={busyId === d.id}>
                      {busyId === d.id ? 'Saving…' : 'Mark received'}
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {shown.length === 0 && !error && <p style={{ ...note, marginTop: 12 }}>No {filter === 'all' ? '' : `${FILTERS.find((f) => f.key === filter).label.toLowerCase()} `}donations.</p>}
    </Layout>
  )
}
