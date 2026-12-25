import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { listCauses } from '../api/causes'
import { createRule, deleteRule, listRules, updateRule } from '../api/money'
import { card, err, note, ok, table, td, th } from '../components/format'

const PRIORITIES = [
  { value: 1, label: '1 – Normal' },
  { value: 2, label: '2' },
  { value: 3, label: '3 – High' },
  { value: 4, label: '4' },
  { value: 5, label: '5 – Urgent' },
]
const emptyForm = { name: '', target: 'cause', cause_id: '', category: '', priority: 3, zakat_only: false, active: true }

// Rules for "where most needed" donations. A cause's share is
// priority x amount it still needs; causes without a rule have priority 1.
export default function AllocationRules() {
  const [rules, setRules] = useState([])
  const [causes, setCauses] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function refresh() {
    try {
      const [r, c] = await Promise.all([listRules(), listCauses()])
      setRules(r.rules || [])
      setCauses(c.causes || [])
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const causeTitle = useMemo(() => Object.fromEntries(causes.map((c) => [String(c.id), c.title])), [causes])
  const categories = useMemo(() => [...new Set(causes.map((c) => c.category).filter(Boolean))].sort(), [causes])

  function startEdit(r) {
    setEditingId(r.id)
    setMessage('')
    setForm({
      name: r.name,
      target: r.cause_id ? 'cause' : 'category',
      cause_id: r.cause_id ? String(r.cause_id) : '',
      category: r.category || '',
      priority: r.priority,
      zakat_only: !!r.zakat_only,
      active: r.active !== false,
    })
  }

  function reset() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    const body = {
      name: form.name.trim(),
      cause_id: form.target === 'cause' ? Number(form.cause_id) || null : null,
      category: form.target === 'category' ? form.category.trim() || null : null,
      priority: Number(form.priority),
      zakat_only: form.zakat_only,
      active: form.active,
    }
    try {
      if (editingId) {
        await updateRule(editingId, body)
        setMessage('Rule updated.')
      } else {
        await createRule(body)
        setMessage('Rule added.')
      }
      reset()
      await refresh()
    } catch (e) {
      setError(e.message)
    }
  }

  async function toggleActive(r) {
    setError('')
    try {
      await updateRule(r.id, { active: !r.active })
      await refresh()
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleDelete(r) {
    if (!confirm(`Delete the rule "${r.name}"?`)) return
    setError('')
    try {
      await deleteRule(r.id)
      if (editingId === r.id) reset()
      setMessage('Rule deleted.')
      await refresh()
    } catch (e) {
      setError(e.message)
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  return (
    <Layout>
      <h1 style={{ margin: '0 0 4px' }}>Allocation rules</h1>
      <p style={{ ...note, marginTop: 0, maxWidth: 760 }}>
        When a donor chooses <b>"where most needed"</b> in the app, the donation is shared between active causes. Each cause gets a
        share based on <b>priority × amount it still needs</b>. Causes without a rule have priority 1. Zakat only ever goes to causes
        that accept zakat. These rules are stored in the app's own database, not the NGO website's.
      </p>

      {message && <p style={ok}>{message}</p>}
      {error && <p style={err}>{error}</p>}

      <form onSubmit={handleSubmit} style={{ ...card, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, margin: '16px 0 20px' }}>
        <h3 style={{ gridColumn: '1 / -1', margin: 0 }}>{editingId ? 'Edit rule' : 'Add a rule'}</h3>
        <label style={lbl}>Name *<input value={form.name} onChange={set('name')} placeholder="e.g. Flood season" required /></label>
        <label style={lbl}>Priority
          <select value={form.priority} onChange={set('priority')}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label style={lbl}>Applies to
          <select value={form.target} onChange={set('target')}>
            <option value="cause">One cause</option>
            <option value="category">A whole category</option>
          </select>
        </label>
        {form.target === 'cause' ? (
          <label style={lbl}>Cause *
            <select value={form.cause_id} onChange={set('cause_id')} required>
              <option value="">Choose a cause…</option>
              {causes.map((c) => <option key={c.id} value={c.id}>{c.title}{c.status !== 'active' ? ` (${c.status})` : ''}</option>)}
            </select>
          </label>
        ) : (
          <label style={lbl}>Category *
            <input list="categories" value={form.category} onChange={set('category')} placeholder="e.g. Emergency" required />
            <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
        )}
        <label style={{ ...lbl, flexDirection: 'row', alignItems: 'center' }}>
          <input type="checkbox" checked={form.zakat_only} onChange={set('zakat_only')} /> Only apply to zakat donations
        </label>
        <label style={{ ...lbl, flexDirection: 'row', alignItems: 'center' }}>
          <input type="checkbox" checked={form.active} onChange={set('active')} /> Active
        </label>
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
          <button type="submit">{editingId ? 'Save rule' : 'Add rule'}</button>
          {editingId && <button type="button" onClick={reset}>Cancel</button>}
        </div>
      </form>

      <table style={table}>
        <thead>
          <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
            <th style={th}>Name</th>
            <th style={th}>Applies to</th>
            <th style={th}>Priority</th>
            <th style={th}>Donations</th>
            <th style={th}>Status</th>
            <th style={th}></th>
          </tr>
        </thead>
        <tbody>
          {rules.map((r) => (
            <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6', opacity: r.active ? 1 : 0.55 }}>
              <td style={td}>{r.name}</td>
              <td style={td}>{r.cause_id ? (causeTitle[String(r.cause_id)] || `Cause #${r.cause_id} (deleted)`) : `Category: ${r.category}`}</td>
              <td style={td}>{PRIORITIES.find((p) => p.value === r.priority)?.label || r.priority}</td>
              <td style={td}>{r.zakat_only ? 'Zakat only' : 'All types'}</td>
              <td style={td}>{r.active ? 'Active' : 'Off'}</td>
              <td style={td}>
                <button onClick={() => startEdit(r)}>Edit</button>{' '}
                <button onClick={() => toggleActive(r)}>{r.active ? 'Turn off' : 'Turn on'}</button>{' '}
                <button onClick={() => handleDelete(r)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rules.length === 0 && !error && <p style={{ ...note, marginTop: 12 }}>No rules yet: every cause has priority 1, so donations are shared by how much each cause still needs.</p>}
    </Layout>
  )
}

const lbl = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#374151' }
