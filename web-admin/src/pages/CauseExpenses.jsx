import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { getCause } from '../api/causes'
import { createExpense, listExpenses } from '../api/money'
import { card, err, formatDate, note, ok, rs, table, td, th, today } from '../components/format'

const emptyForm = () => ({ vendor_name: '', purpose: '', amount: '', payment_date: today(), ntn_number: '' })

// Expenses for one cause. Recording one uses the cause's received donations,
// oldest first, so donors can see where their money went.
export default function CauseExpenses() {
  const { id } = useParams()
  const [cause, setCause] = useState(null)
  const [data, setData] = useState({ expenses: [], total_spent: 0, raised_amount: 0 })
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function refresh() {
    try {
      const [c, e] = await Promise.all([getCause(id), listExpenses(id)])
      setCause(c.cause)
      setData(e)
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    refresh()
  }, [id])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    const body = {
      vendor_name: form.vendor_name.trim(),
      purpose: form.purpose.trim(),
      amount: Number(form.amount),
      payment_date: form.payment_date || undefined,
      ntn_number: form.ntn_number.trim() || undefined,
    }
    if (!(body.amount > 0)) return setError('Amount must be more than 0.')
    setSaving(true)
    try {
      const r = await createExpense(id, body)
      let msg = `Expense of ${rs(r.expense.amount)} recorded. It used ${r.donations_used} donation${r.donations_used === 1 ? '' : 's'}`
      msg += r.donations_fully_utilized ? `, ${r.donations_fully_utilized} now fully used.` : '.'
      if (r.unassigned_amount > 0) {
        msg += ` ${rs(r.unassigned_amount)} could not be matched to received donations (not enough received money for this cause yet).`
      }
      setMessage(msg)
      setForm(emptyForm())
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const available = Math.max((data.raised_amount || 0) - (data.total_spent || 0), 0)

  return (
    <Layout>
      <p style={{ margin: '0 0 8px' }}><Link to="/causes">‹ Causes</Link></p>
      <h1 style={{ margin: '0 0 4px' }}>Expenses: {cause ? cause.title : '…'}</h1>
      <p style={{ ...note, marginTop: 0 }}>
        Recording an expense links it to this cause's received donations, oldest first. Those donors can then see in the app
        where their money went.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, margin: '16px 0' }}>
        <div style={card}><div style={note}>Raised (received)</div><div style={{ fontSize: 22, fontWeight: 700 }}>{rs(data.raised_amount)}</div></div>
        <div style={card}><div style={note}>Spent</div><div style={{ fontSize: 22, fontWeight: 700 }}>{rs(data.total_spent)}</div></div>
        <div style={card}><div style={note}>Not yet spent</div><div style={{ fontSize: 22, fontWeight: 700 }}>{rs(available)}</div></div>
      </div>

      {message && <p style={ok}>{message}</p>}
      {error && <p style={err}>{error}</p>}

      <form onSubmit={handleSubmit} style={{ ...card, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
        <h3 style={{ gridColumn: '1 / -1', margin: 0 }}>Record an expense</h3>
        <label style={lbl}>Purpose *<input value={form.purpose} onChange={set('purpose')} placeholder="e.g. Ration bags for 20 families" required /></label>
        <label style={lbl}>Vendor *<input value={form.vendor_name} onChange={set('vendor_name')} placeholder="e.g. Karachi Ration Depot" required /></label>
        <label style={lbl}>Amount (Rs) *<input type="number" min="1" step="0.01" value={form.amount} onChange={set('amount')} required /></label>
        <label style={lbl}>Payment date<input type="date" value={form.payment_date} onChange={set('payment_date')} /></label>
        <label style={lbl}>Vendor NTN (optional)<input value={form.ntn_number} onChange={set('ntn_number')} inputMode="numeric" pattern="\d*" title="Digits only" /></label>
        <div style={{ display: 'flex', alignItems: 'end' }}>
          <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Record expense'}</button>
        </div>
      </form>

      <table style={table}>
        <thead>
          <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
            <th style={th}>Date</th>
            <th style={th}>Purpose</th>
            <th style={th}>Vendor</th>
            <th style={th}>NTN</th>
            <th style={th}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {data.expenses.map((x) => (
            <tr key={x.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
              <td style={td}>{formatDate(x.payment_date || x.created_at)}</td>
              <td style={td}>{x.purpose}</td>
              <td style={td}>{x.vendor_name}</td>
              <td style={td}>{x.ntn_number || ''}</td>
              <td style={{ ...td, fontWeight: 600 }}>{rs(x.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.expenses.length === 0 && !error && <p style={{ ...note, marginTop: 12 }}>No expenses recorded for this cause yet.</p>}
    </Layout>
  )
}

const lbl = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#374151' }
