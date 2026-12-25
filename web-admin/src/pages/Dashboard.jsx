import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { getStats } from '../api/stats'
import { card, err, note, rs, table, td, th, TYPE_LABELS } from '../components/format'

// Chart colours (one data hue; text stays in neutral inks).
const C = {
  series: '#257de0',
  track: '#e5e7eb',
  text: '#191919',
  muted: '#666666',
  grid: '#eeeeee',
}

const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  async function refresh() {
    setError('')
    try {
      setStats(await getStats())
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Dashboard</h1>
        <button onClick={refresh}>Refresh</button>
      </div>
      {error && <p style={err}>{error}</p>}
      {!stats && !error && <p style={note}>Loading…</p>}
      {stats && <DashboardBody stats={stats} />}
    </Layout>
  )
}

function DashboardBody({ stats }) {
  const { totals, by_type: byType, causes, monthly, recurring } = stats
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
        <Tile label="Raised (received)" value={rs(totals.raised)} sub={`${totals.donations_count} donations · ${totals.donors_count} donors`} />
        <Tile label="Spent" value={rs(totals.spent)} sub="Recorded expenses" />
        <Tile label="Not yet spent" value={rs(totals.unspent)} sub="Raised minus spent" />
        <Tile
          label="Waiting to be received"
          value={rs(totals.pending_amount)}
          sub={<Link to="/donations">{totals.pending_count} pending donation{totals.pending_count === 1 ? '' : 's'} ›</Link>}
        />
        <Tile label="Monthly donations" value={`${rs(recurring.monthly_amount)}/mo`} sub={`${recurring.active_count} active`} />
        <Tile label="Active causes" value={totals.active_causes} sub={<Link to="/causes">Manage causes ›</Link>} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1fr) minmax(360px, 1.4fr)', gap: 16, marginBottom: 20 }}>
        <section style={card}>
          <h3 style={h3}>Received by donation type</h3>
          <TypeBars rows={byType} total={totals.raised} />
        </section>
        <section style={card}>
          <h3 style={h3}>Received per month (last 6 months)</h3>
          <MonthlyBars rows={monthly} />
        </section>
      </div>

      <section style={card}>
        <h3 style={h3}>Progress per cause</h3>
        <table style={table}>
          <thead>
            <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
              <th style={th}>Cause</th>
              <th style={{ ...th, width: '34%' }}>Raised of goal</th>
              <th style={th}>Spent</th>
              <th style={th}>Pending</th>
              <th style={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {causes.map((c) => (
              <tr key={c.id} style={{ borderBottom: '1px solid #f3f4f6', opacity: c.status === 'active' ? 1 : 0.6 }}>
                <td style={td}><Link to={`/causes/${c.id}/expenses`}>{c.title}</Link></td>
                <td style={td}><Progress value={c.raised_amount} target={c.target_amount} percent={c.percent} /></td>
                <td style={td}>{rs(c.spent)}</td>
                <td style={td}>{c.pending_amount ? rs(c.pending_amount) : '–'}</td>
                <td style={td}>{c.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {causes.length === 0 && <p style={{ ...note, marginTop: 12 }}>No causes yet.</p>}
      </section>
    </>
  )
}

const h3 = { margin: '0 0 12px', fontSize: 15, color: C.text }

function Tile({ label, value, sub }) {
  return (
    <div style={card}>
      <div style={{ ...note, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: C.text }}>{value}</div>
      <div style={{ ...note, marginTop: 4 }}>{sub}</div>
    </div>
  )
}

// Horizontal bars: one per donation type, labelled with name, amount and share.
function TypeBars({ rows, total }) {
  const max = Math.max(...rows.map((r) => r.amount), 1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {rows.map((r) => {
        const share = total > 0 ? Math.round((r.amount / total) * 100) : 0
        return (
          <div key={r.type} title={`${TYPE_LABELS[r.type]}: ${rs(r.amount)} from ${r.count} donation${r.count === 1 ? '' : 's'} (${share}%)`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4, color: C.text }}>
              <span>{TYPE_LABELS[r.type]}</span>
              <span><b>{rs(r.amount)}</b> <span style={{ color: C.muted }}>· {share}%</span></span>
            </div>
            <div style={{ height: 10, background: C.track, borderRadius: 4 }}>
              <div style={{ width: `${(r.amount / max) * 100}%`, height: '100%', background: C.series, borderRadius: 4, minWidth: r.amount > 0 ? 4 : 0 }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Vertical bars with a hover tooltip; only the highest month is labelled on the bar.
function MonthlyBars({ rows }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(...rows.map((r) => r.amount), 0)
  const top = rows.reduce((best, r) => (r.amount > (best?.amount ?? 0) ? r : best), null)
  const H = 150
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: H, borderBottom: `1px solid ${C.grid}`, paddingTop: 20 }}>
        {rows.map((r) => {
          const h = max > 0 ? Math.max((r.amount / max) * (H - 20), r.amount > 0 ? 4 : 0) : 0
          return (
            <div
              key={r.month}
              onMouseEnter={() => setHover(r)}
              onMouseLeave={() => setHover(null)}
              style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', cursor: 'default' }}
            >
              {!hover && top && r.month === top.month && <div style={{ fontSize: 12, color: C.text, marginBottom: 4, whiteSpace: 'nowrap' }}>{rs(r.amount)}</div>}
              <div style={{ width: '60%', maxWidth: 36, height: h, background: C.series, borderRadius: '4px 4px 0 0', opacity: hover && hover.month !== r.month ? 0.55 : 1 }} />
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
        {rows.map((r) => (
          <div key={r.month} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: C.muted }}>{monthLabel(r.month)}</div>
        ))}
      </div>
      {hover && (
        <div style={{ position: 'absolute', top: 0, right: 0, background: '#fff', border: '1px solid #e5e7eb', borderRadius: 6, padding: '6px 10px', fontSize: 12, color: C.text, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
          <b>{monthLabel(hover.month)} {hover.month.slice(0, 4)}</b>: {rs(hover.amount)} · {hover.count} donation{hover.count === 1 ? '' : 's'}
        </div>
      )}
      {max === 0 && <p style={{ ...note, marginTop: 8 }}>No received donations in the last 6 months.</p>}
    </div>
  )
}

function Progress({ value, target, percent }) {
  return (
    <div title={`${rs(value)} of ${rs(target)}`}>
      <div style={{ height: 8, background: C.track, borderRadius: 4, marginBottom: 4 }}>
        <div style={{ width: `${percent ?? 0}%`, height: '100%', background: C.series, borderRadius: 4, minWidth: value > 0 ? 4 : 0 }} />
      </div>
      <div style={{ fontSize: 12, color: C.muted }}>
        {rs(value)} of {target ? rs(target) : 'no goal'}{percent != null ? ` · ${percent}%` : ''}
      </div>
    </div>
  )
}
