import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { listEvents } from '../api/events'
import {
  SKILLS,
  assignVolunteer,
  getMatches,
  getRegistrations,
  listVolunteers,
  sendEventReminders,
  updateRegistration,
} from '../api/volunteers'
import { card, err, formatDate, note, ok, table, td, th, today } from '../components/format'

const REG_STYLES = {
  registered: { label: 'Applied', color: '#92400e', background: '#fef3c7' },
  confirmed: { label: 'Confirmed', color: '#166534', background: '#dcfce7' },
  attended: { label: 'Attended', color: '#1e40af', background: '#dbeafe' },
  cancelled: { label: 'Cancelled', color: '#475569', background: '#e2e8f0' },
}

function Badge({ status }) {
  const s = REG_STYLES[status] || REG_STYLES.registered
  return <span style={{ ...s, padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600 }}>{s.label}</span>
}

function Skills({ skills, highlight = [] }) {
  if (!skills || !skills.length) return <span style={note}>none listed</span>
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
      {skills.map((s) => {
        const hit = highlight.includes(s)
        return (
          <span
            key={s}
            style={{
              fontSize: 12,
              padding: '2px 8px',
              borderRadius: 999,
              background: hit ? '#dcfce7' : '#f3f4f6',
              color: hit ? '#166534' : '#374151',
              fontWeight: hit ? 700 : 400,
            }}
          >
            {s}
          </span>
        )
      })}
    </span>
  )
}

// Volunteers: pick an event to see who applied, ranked skill matches and
// assign; below, every volunteer and their skills.
export default function Volunteers() {
  const [params, setParams] = useSearchParams()
  const [events, setEvents] = useState([])
  const [volunteers, setVolunteers] = useState([])
  const [eventId, setEventId] = useState(params.get('event') || '')
  const [matchData, setMatchData] = useState(null)
  const [registrations, setRegistrations] = useState([])
  const [skillFilter, setSkillFilter] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([listEvents(), listVolunteers()])
      .then(([e, v]) => {
        const evs = e.events || []
        setEvents(evs)
        setVolunteers(v.volunteers || [])
        if (!eventId) {
          const next = evs.find((x) => x.event_date >= today() && !['cancelled', 'completed'].includes(x.status))
          if (next) setEventId(String(next.id))
        }
      })
      .catch((e) => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadEvent(id = eventId) {
    if (!id) {
      setMatchData(null)
      setRegistrations([])
      return
    }
    try {
      const [m, r] = await Promise.all([getMatches(id), getRegistrations(id)])
      setMatchData(m)
      setRegistrations(r.registrations || [])
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    setMessage('')
    loadEvent(eventId)
    if (eventId) setParams({ event: eventId }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  const event = events.find((e) => String(e.id) === String(eventId))
  const shownEvents = useMemo(
    () => events.filter((e) => showAll || (e.event_date >= today() && !['cancelled', 'completed'].includes(e.status))),
    [events, showAll]
  )
  const filteredVolunteers = volunteers.filter((v) => !skillFilter || (v.skills || []).includes(skillFilter))

  async function handleAssign(m) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const r = await assignVolunteer(eventId, m.donor_id)
      setMessage(
        r.over_capacity
          ? `${m.name} assigned — over capacity: the slots for their skills (or the event's volunteer limit) were already full.`
          : `${m.name} assigned and notified.`
      )
      await loadEvent()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleStatus(reg, status) {
    setError('')
    setMessage('')
    try {
      await updateRegistration(eventId, reg.id, status)
      await loadEvent()
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleReminders() {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const r = await sendEventReminders()
      const lines = (r.events || []).map((e) => `${e.title}: ${e.sent} sent${e.skipped ? `, ${e.skipped} already reminded` : ''}`)
      setMessage(
        r.events && r.events.length
          ? `Reminders sent: ${r.sent}. ${lines.join(' · ')}`
          : 'No events today or tomorrow with confirmed volunteers.'
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const reqs = (matchData && matchData.requirements) || []
  const overall = matchData && matchData.max_volunteers ? `${matchData.confirmed_count} / ${matchData.max_volunteers}` : null

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1>Volunteers</h1>
        <div style={{ textAlign: 'right' }}>
          <button onClick={handleReminders} disabled={busy}>Send event reminders</button>
          <div style={note}>To confirmed volunteers of events today or tomorrow. Never sends twice.</div>
        </div>
      </div>
      {error && <p style={err}>{error}</p>}
      {message && <p style={ok}>{message}</p>}

      <section style={{ ...card, marginBottom: 24 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <label>
            <strong>Event: </strong>
            <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Choose an event…</option>
              {shownEvents.map((e) => (
                <option key={e.id} value={e.id}>
                  {formatDate(e.event_date)} — {e.title}
                </option>
              ))}
            </select>
          </label>
          <label style={note}>
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> include past / cancelled events
          </label>
        </div>

        {event && (
          <>
            <p style={{ margin: '4px 0 12px' }}>
              <strong>{event.title}</strong> · {formatDate(event.event_date)}
              {event.location ? ` · ${event.location}` : ''}
              {overall ? ` · ${overall} volunteers confirmed` : ''}
            </p>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {reqs.length === 0 && <span style={note}>No skill requirements yet — add them on the Events page.</span>}
              {reqs.map((r) => (
                <span
                  key={r.skill}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    fontSize: 13,
                    background: r.filled > r.slots ? '#fee2e2' : r.full ? '#dcfce7' : '#f3f4f6',
                    color: r.filled > r.slots ? '#b91c1c' : '#111827',
                  }}
                >
                  {r.skill}: {r.filled} / {r.slots}
                  {r.filled > r.slots ? ' (over capacity)' : r.full ? ' ✓' : ''}
                </span>
              ))}
            </div>

            <h3 style={{ margin: '8px 0' }}>Registrations ({registrations.length})</h3>
            {registrations.length === 0 ? (
              <p style={note}>Nobody has applied yet.</p>
            ) : (
              <table style={{ ...table, marginBottom: 20 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <th style={th}>Name</th>
                    <th style={th}>Contact</th>
                    <th style={th}>Skills</th>
                    <th style={th}>Note</th>
                    <th style={th}>Status</th>
                    <th style={th}></th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={td}>{r.name}</td>
                      <td style={td}>
                        {r.email}
                        {r.phone ? <div style={note}>{r.phone}</div> : null}
                      </td>
                      <td style={td}><Skills skills={r.skills} highlight={reqs.map((x) => x.skill)} /></td>
                      <td style={td}>{r.notes || ''}</td>
                      <td style={td}><Badge status={r.status} /></td>
                      <td style={{ ...td, whiteSpace: 'nowrap' }}>
                        {r.status === 'confirmed' && (
                          <>
                            <button onClick={() => handleStatus(r, 'attended')}>Mark attended</button>{' '}
                            <button onClick={() => handleStatus(r, 'cancelled')}>Cancel</button>
                          </>
                        )}
                        {r.status === 'attended' && <button onClick={() => handleStatus(r, 'confirmed')}>Undo attended</button>}
                        {r.status === 'cancelled' && <button onClick={() => handleStatus(r, 'registered')}>Restore</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <h3 style={{ margin: '8px 0' }}>Best matches</h3>
            <p style={{ ...note, marginTop: 0 }}>
              Score = 10 per required skill they have + 3 if their city is in the event location + 2 if they applied. Confirmed
              volunteers are not listed.
            </p>
            {matchData && matchData.matches.length === 0 ? (
              <p style={note}>No volunteers to suggest.</p>
            ) : (
              <table style={table}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <th style={th}>Score</th>
                    <th style={th}>Name</th>
                    <th style={th}>Skills (matching in green)</th>
                    <th style={th}>City</th>
                    <th style={th}>Applied</th>
                    <th style={th}></th>
                  </tr>
                </thead>
                <tbody>
                  {(matchData ? matchData.matches : []).map((m) => (
                    <tr key={m.donor_id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ ...td, fontWeight: 700 }}>{m.score}</td>
                      <td style={td}>{m.name}</td>
                      <td style={td}><Skills skills={m.skills} highlight={m.matched_skills} /></td>
                      <td style={td}>{m.city || ''}{m.city_match ? ' ✓' : ''}</td>
                      <td style={td}>{m.registered ? 'Yes' : ''}</td>
                      <td style={td}>
                        <button onClick={() => handleAssign(m)} disabled={busy}>Assign</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </section>

      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>All volunteers ({filteredVolunteers.length})</h2>
          <label>
            Skill:{' '}
            <select value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)}>
              <option value="">Any</option>
              {SKILLS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        {filteredVolunteers.length === 0 ? (
          <p style={note}>No volunteers yet. Donors become volunteers from the Profile tab in the mobile app.</p>
        ) : (
          <table style={table}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                <th style={th}>Name</th>
                <th style={th}>Email</th>
                <th style={th}>Phone</th>
                <th style={th}>City</th>
                <th style={th}>Skills</th>
                <th style={th}>Availability</th>
              </tr>
            </thead>
            <tbody>
              {filteredVolunteers.map((v) => (
                <tr key={v.donor_id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={td}>{v.name}</td>
                  <td style={td}>{v.email}</td>
                  <td style={td}>{v.phone || ''}</td>
                  <td style={td}>{v.city || ''}</td>
                  <td style={td}><Skills skills={v.skills} highlight={skillFilter ? [skillFilter] : []} /></td>
                  <td style={td}>{v.availability || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </Layout>
  )
}
