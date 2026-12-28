import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { listEvents, createEvent, updateEvent, deleteEvent } from '../api/events'
import { SKILLS, setRequirements } from '../api/volunteers'
import { card, err, formatDate, note, ok, table, td, th } from '../components/format'

// The NGO database's values (events.event_type / events.status enums).
const EVENT_TYPES = [
  ['charity_drive', 'Charity drive'],
  ['iftar', 'Iftar'],
  ['distribution', 'Distribution'],
  ['Fundraising', 'Fundraising'],
  ['Community Service', 'Community service'],
  ['other', 'Other'],
]
const EVENT_STATUSES = ['upcoming', 'Scheduled', 'ongoing', 'completed', 'cancelled']
const typeLabel = Object.fromEntries(EVENT_TYPES)

const emptyForm = {
  title: '',
  description: '',
  location: '',
  event_date: '',
  event_type: 'other',
  max_volunteers: '',
  status: 'upcoming',
  requirements: [],
}

export default function Events() {
  const [events, setEvents] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  async function refresh() {
    try {
      const data = await listEvents()
      setEvents(data.events || [])
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  // ----- skill requirements editor -----
  const usedSkills = form.requirements.map((r) => r.skill)
  function addRequirement() {
    const next = SKILLS.find((s) => !usedSkills.includes(s))
    if (next) setForm({ ...form, requirements: [...form.requirements, { skill: next, slots: 1 }] })
  }
  function changeRequirement(i, patch) {
    setForm({ ...form, requirements: form.requirements.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  }
  function removeRequirement(i) {
    setForm({ ...form, requirements: form.requirements.filter((_, j) => j !== i) })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    const { requirements, ...rest } = form
    const payload = {
      ...rest,
      max_volunteers: rest.max_volunteers === '' ? null : Number(rest.max_volunteers),
    }
    if (!editingId) delete payload.status
    setSaving(true)
    try {
      const saved = editingId ? await updateEvent(editingId, payload) : await createEvent(payload)
      const id = saved.event.id
      await setRequirements(
        id,
        requirements.map((r) => ({ skill: r.skill, slots: Number(r.slots) || 1 }))
      )
      setMessage(editingId ? 'Event updated.' : 'Event added.')
      setForm(emptyForm)
      setEditingId(null)
      refresh()
    } catch (e2) {
      setError(e2.message)
    } finally {
      setSaving(false)
    }
  }

  function startEdit(ev) {
    setEditingId(ev.id)
    setMessage('')
    setForm({
      title: ev.title,
      description: ev.description || '',
      location: ev.location || '',
      event_date: ev.event_date ? ev.event_date.slice(0, 10) : '',
      event_type: ev.event_type || 'other',
      max_volunteers: ev.max_volunteers ?? '',
      status: ev.status || 'upcoming',
      requirements: (ev.requirements || []).map((r) => ({ ...r })),
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDelete(id) {
    if (!confirm('Delete this event?')) return
    setError('')
    try {
      await deleteEvent(id)
      refresh()
    } catch (e) {
      setError(`${e.message}. Events with volunteer registrations can't be deleted — set the status to "cancelled" instead.`)
    }
  }

  return (
    <Layout>
      <h1 style={{ marginBottom: 20 }}>Events</h1>
      {error && <p style={err}>{error}</p>}
      {message && <p style={ok}>{message}</p>}

      <form onSubmit={handleSubmit} style={{ ...card, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>{editingId ? 'Edit event' : 'New event'}</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <input placeholder="Title" value={form.title} onChange={set('title')} required style={{ minWidth: 220 }} />
          <select value={form.event_type} onChange={set('event_type')}>
            {EVENT_TYPES.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          <input type="date" value={form.event_date} onChange={set('event_date')} required />
          <input placeholder="Location" value={form.location} onChange={set('location')} />
          <input
            type="number"
            min="1"
            placeholder="Max volunteers"
            value={form.max_volunteers}
            onChange={set('max_volunteers')}
            style={{ width: 130 }}
          />
          {editingId && (
            <select value={form.status} onChange={set('status')}>
              {EVENT_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
        </div>
        <textarea
          placeholder="Description"
          value={form.description}
          onChange={set('description')}
          rows={2}
          style={{ width: '100%', boxSizing: 'border-box', marginBottom: 12 }}
        />

        <div style={{ marginBottom: 12 }}>
          <strong>Volunteer skills needed</strong>
          <span style={{ ...note, marginLeft: 8 }}>Used to rank volunteers on the Volunteers page.</span>
          {form.requirements.map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
              <select value={r.skill} onChange={(e) => changeRequirement(i, { skill: e.target.value })}>
                {SKILLS.filter((s) => s === r.skill || !usedSkills.includes(s)).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={r.slots}
                onChange={(e) => changeRequirement(i, { slots: e.target.value })}
                style={{ width: 70 }}
              />
              <span style={note}>people</span>
              <button type="button" onClick={() => removeRequirement(i)}>Remove</button>
            </div>
          ))}
          {usedSkills.length < SKILLS.length && (
            <div style={{ marginTop: 6 }}>
              <button type="button" onClick={addRequirement}>+ Add skill</button>
            </div>
          )}
        </div>

        <button type="submit" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update event' : 'Add event'}</button>{' '}
        {editingId && (
          <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm) }}>Cancel</button>
        )}
      </form>

      <table style={table}>
        <thead>
          <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
            <th style={th}>Date</th>
            <th style={th}>Title</th>
            <th style={th}>Type</th>
            <th style={th}>Location</th>
            <th style={th}>Volunteers</th>
            <th style={th}>Skills needed</th>
            <th style={th}>Status</th>
            <th style={th}></th>
          </tr>
        </thead>
        <tbody>
          {events.map((ev) => (
            <tr key={ev.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
              <td style={{ ...td, whiteSpace: 'nowrap' }}>{formatDate(ev.event_date)}</td>
              <td style={td}>{ev.title}</td>
              <td style={td}>{typeLabel[ev.event_type] || ev.event_type}</td>
              <td style={td}>{ev.location}</td>
              <td style={td}>{ev.attending_volunteers || 0}{ev.max_volunteers ? ` / ${ev.max_volunteers}` : ''}</td>
              <td style={td}>
                {(ev.requirements || []).map((r) => `${r.skill} × ${r.slots}`).join(', ') || <span style={note}>—</span>}
              </td>
              <td style={td}>{ev.status}</td>
              <td style={{ ...td, whiteSpace: 'nowrap' }}>
                <Link to={`/volunteers?event=${ev.id}`}>Volunteers</Link>{' '}
                <button onClick={() => startEdit(ev)}>Edit</button>{' '}
                <button onClick={() => handleDelete(ev.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Layout>
  )
}
