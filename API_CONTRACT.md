# Khidmat NGO Management System — API Contract

**Base URL (local dev):** `http://localhost:8000/api`
**Base URL (deployed dev, Render):** https://khidmat-backend-3wia.onrender.com/api

**Auth:** All protected routes require a header:
```
Authorization: Bearer <jwt_token>
```
Get a token from `/auth/signup` or `/auth/login`.

**Roles:** `donor`, `volunteer`, `admin`. Some routes are restricted to `admin` only — noted per endpoint.

**Standard error format** (all endpoints):
```json
{ "error": "Human-readable message" }
```

---

## Auth

### POST /auth/signup
Create a new user account. No auth required.

**Request body:**
```json
{
  "name": "Test User",
  "email": "test@example.com",
  "password": "password123",
  "role": "donor",       // optional, defaults to "donor". One of: donor, volunteer, admin
  "phone": "03001234567" // optional
}
```

**Response `201`:**
```json
{
  "user": {
    "id": "uuid",
    "name": "Test User",
    "email": "test@example.com",
    "role": "donor",
    "phone": "03001234567",
    "created_at": "2026-09-05T08:35:11.017Z"
  },
  "token": "eyJhbGci..."
}
```

**Errors:** `400` missing fields, `409` email already exists.

---

### POST /auth/login
Log in an existing user. No auth required.

**Request body:**
```json
{
  "email": "test@example.com",
  "password": "password123"
}
```

**Response `200`:**
```json
{
  "user": {
    "id": "uuid",
    "name": "Test User",
    "email": "test@example.com",
    "role": "donor",
    "phone": null
  },
  "token": "eyJhbGci..."
}
```

**Errors:** `400` missing fields, `401` invalid email or password.

---

### GET /auth/me
Get the logged-in user's profile. **Requires auth.**

**Response `200`:**
```json
{
  "user": {
    "id": "uuid",
    "name": "Test User",
    "email": "test@example.com",
    "role": "donor",
    "phone": null,
    "created_at": "2026-09-05T08:35:11.017Z"
  }
}
```

**Errors:** `401` missing/invalid/expired token, `404` user not found.

---

## Causes

### GET /causes
List all causes. **Requires auth** (any role).

**Response `200`:**
```json
{
  "causes": [
    {
      "id": "uuid",
      "title": "Clean Water for Thar",
      "description": "...",
      "category": "health",
      "target_amount": 500000,
      "raised_amount": 120000,
      "zakat_eligible": true,
      "status": "active",
      "created_at": "2026-09-01T00:00:00Z"
    }
  ]
}
```

### GET /causes/:id
Get a single cause by ID. **Requires auth.**

**Response `200`:** same shape as one item above.
**Errors:** `404` cause not found.

### POST /causes
Create a new cause. **Requires auth, admin only.**

**Request body:**
```json
{
  "title": "Clean Water for Thar",
  "description": "...",
  "category": "health",
  "target_amount": 500000,
  "zakat_eligible": true
}
```

**Response `201`:** the created cause object.
**Errors:** `400` missing fields, `403` not admin.

### PUT /causes/:id
Update a cause. **Requires auth, admin only.** Same body shape as POST (partial updates allowed).

**Response `200`:** the updated cause object.
**Errors:** `403` not admin, `404` not found.

### DELETE /causes/:id
Delete a cause. **Requires auth, admin only.**

**Response `200`:**
```json
{ "message": "Cause deleted" }
```
**Errors:** `403` not admin, `404` not found.

---

## Events

### GET /events
List all events. **Requires auth.**

**Response `200`:**
```json
{
  "events": [
    {
      "id": "uuid",
      "title": "Ramadan Food Drive",
      "description": "...",
      "cause_id": "uuid | null",
      "location": "Karachi",
      "event_date": "2026-09-20T14:00:00Z",
      "status": "upcoming"
    }
  ]
}
```

### GET /events/:id
Get a single event. **Requires auth.**
**Errors:** `404` not found.

### POST /events
Create an event. **Requires auth, admin only.**

**Request body:**
```json
{
  "title": "Ramadan Food Drive",
  "description": "...",
  "cause_id": "uuid",     // optional
  "location": "Karachi",
  "event_date": "2026-09-20T14:00:00Z"
}
```
**Response `201`:** the created event object.

### PUT /events/:id
Update an event. **Requires auth, admin only.** Same body shape as POST (partial updates allowed).

### DELETE /events/:id
Delete an event. **Requires auth, admin only.**
**Response `200`:** `{ "message": "Event deleted" }`

---

## Donations

### POST /donations
Create a one-time donation. **Requires auth** (donor or admin).

**Request body:**
```json
{
  "cause_id": "uuid",
  "amount": 5000,
  "type": "one_time"   // one_time | zakat | recurring (Sprint 1: use one_time)
}
```

**Response `201`:**
```json
{
  "donation": {
    "id": "uuid",
    "user_id": "uuid",
    "cause_id": "uuid",
    "amount": 5000,
    "type": "one_time",
    "status": "completed",
    "created_at": "2026-09-05T09:00:00Z"
  }
}
```
**Errors:** `400` missing/invalid amount, `404` cause not found.

### GET /donations/me
List donations made by the logged-in user. **Requires auth.**

**Response `200`:**
```json
{
  "donations": [
    {
      "id": "uuid",
      "cause_id": "uuid",
      "cause_title": "Clean Water for Thar",
      "amount": 5000,
      "type": "one_time",
      "status": "completed",
      "created_at": "2026-09-05T09:00:00Z"
    }
  ]
}
```

### GET /donations/cause/:causeId
List all donations made to a specific cause. **Requires auth, admin only.**

**Response `200`:** same array shape as above, without `cause_title`.

### GET /donations
List all donations (admin dashboard view). **Requires auth, admin only.**

**Response `200`:**
```json
{
  "donations": [
    {
      "id": "uuid",
      "donor_name": "Test User",
      "cause_title": "Clean Water for Thar",
      "amount": 5000,
      "type": "one_time",
      "status": "completed",
      "created_at": "2026-09-05T09:00:00Z"
    }
  ]
}
```

---

## Status codes used across the API

| Code | Meaning |
|---|---|
| 200 | Success |
| 201 | Resource created |
| 400 | Bad request / missing fields |
| 401 | Not authenticated (missing/invalid/expired token) |
| 403 | Authenticated but not authorized (wrong role) |
| 404 | Resource not found |
| 409 | Conflict (e.g. duplicate email) |
| 500 | Server error |

---

## Notes for B (Web Admin) and C (Mobile)
- Store the JWT securely after login/signup — `expo-secure-store` on mobile, and something like an httpOnly-safe approach or at minimum a non-XSS-exposed store on web.
- Attach the token to every protected request as `Authorization: Bearer <token>`.
- `/causes`, `/events`, and the `GET` donation endpoints are implemented incrementally — check with Person A on which are live before integrating. This doc will be updated as endpoints ship.
- Dates are ISO 8601 strings in UTC — format them client-side for display.

---

## Sprint 2 — on the NGO database (Person A: money side)

The backend now runs on the NGO website's database. **All ids are numbers** (not uuid strings).

### Changes to existing endpoints
- **Signup** body: `{ name, email, password (min 6), phone?, city? }`. Always creates a **donor** (`role` is ignored; the NGO has only `donor` and `admin`; volunteers are donors who register for events). Emails are matched case-insensitively. Creates a Supabase Auth login like the website. `409` if the email exists, including emails the NGO has as guest donors/volunteers (message asks them to contact the NGO).
- **User** object: `{ id, name, email, role: "donor"|"admin", phone, city, donor_id, admin_id, created_at: null }`.
- **Cause** object adds `donation_type` (`Both` | `Regular Donation` | `Zakat`), `accepts_general`, `image_url`, `video_url`. `zakat_eligible` = Both or Zakat; `accepts_general` (general/sadaqah) = Both or Regular Donation. Creating/updating a cause accepts `donation_type`, or `zakat_eligible: true` (= Both) / `false` (= Regular Donation). `status`: `active | completed | paused`. Deleting a cause that has donations returns `409` (pause or complete it instead).
- **Event** object: `{ id, title, description, event_type, location, event_date: "YYYY-MM-DD", status, max_volunteers, attending_volunteers, image_url, created_at, cause_id: null }`. `event_type`: `charity_drive | iftar | distribution | Fundraising | other | Community Service` (default `other`). `status`: `upcoming | ongoing | completed | cancelled | Scheduled`.
- **Donation** object: `{ id, donor_id, cause_id, cause_title, amount, type: "general"|"zakat"|"sadaqah", status: "pending"|"received"|"utilized", notes, created_at }` (admin lists add `donor_name`, `user_id`).

### Donation lifecycle
`pending` (donor gives in the app) → `received` (admin confirms the money arrived; the cause's raised amount goes up) → `utilized` (admin expenses have used all of it).

### POST /donations
```json
{ "cause_id": 3, "amount": 5000, "type": "zakat", "recurring": false }
```
- `cause_id` optional: leave out = **where most needed**, split by the allocation rules into **one donation per cause**.
- `type`: `general` (default) | `zakat` | `sadaqah`. Old values still work: `one_time` = general, `recurring` (+ `is_zakat`).
- `recurring: true` also saves a monthly schedule; this call is the first month.

**Response `201`:**
```json
{
  "donation": { ... first donation ... },
  "donations": [ { "id": 41, "cause_id": 3, "cause_title": "Flood Relief", "amount": 2500, "type": "zakat", "status": "pending", ... } ],
  "allocations": [ { "cause_id": 3, "cause_title": "Flood Relief", "amount": 2500, "priority": 3, "needed": 200000 } ],
  "recurring": null
}
```
**Errors:** `400` bad amount/type, zakat to a cause that doesn't take zakat, general/sadaqah to a zakat-only cause, or no active cause for "where most needed". `403` account has no donor profile (e.g. admins). `404` cause not found.

### POST /donations/preview
Same body. Returns `{ "allocations": [...] }` without saving: show the split before the donor confirms.

### PATCH /donations/:id/status (admin)
`{ "status": "received" }` confirms a pending donation, adds it to the cause's raised amount and notifies the donor. `409` if it isn't pending.

### GET /donations/:id/tracking (owner or admin)
```json
{
  "donation": { ... },
  "utilizations": [ { "id", "expense_id", "description", "amount": 2000, "date": "2026-12-24", "proof_url", "vendor_name": "Pump Co", "purpose": "Hand pump in Mithi" } ],
  "summary": { "amount": 5000, "utilized": 2000, "remaining": 3000, "percent_utilized": 40 },
  "steps": [ { "status": "pending", "label": "Donation recorded", "done": true, "at": "..." },
             { "status": "received", "label": "Received by the NGO", "done": true },
             { "status": "utilized", "label": "Fully spent on the cause", "done": false } ]
}
```

### GET /donations/recurring/me · DELETE /donations/recurring/:id
`{ "recurring": [ { "id", "cause_id", "cause_title", "amount", "type", "interval": "monthly", "next_charge_date", "active", "created_at" } ] }`. `cause_title` is "Where most needed" when `cause_id` is null.

### Expenses: GET /causes/:id/expenses · POST /causes/:id/expenses (admin)
```json
{ "vendor_name": "Pump Co", "purpose": "Hand pump in Mithi", "amount": 2000, "payment_date": "2026-12-24", "notes": "", "ntn_number": "1234567", "proof_url": "https://..." }
```
Saves the expense and spends the cause's **received** donations on it, oldest first (writes `donation_utilizations`). Donations that are fully spent become `utilized`. Each affected donor is notified.
**Response `201`:** `{ "expense": {...}, "donations_used": 3, "donations_fully_utilized": 1, "donors_notified": 2, "unassigned_amount": 0 }`. `unassigned_amount` > 0 means there wasn't enough unspent received money.
GET returns `{ "expenses": [...], "total_spent": 6000, "raised_amount": 45000 }`.

### Allocation rules (admin): GET / POST /allocation-rules · PUT / DELETE /allocation-rules/:id
```json
{ "name": "Flood emergency", "cause_id": 3, "category": null, "priority": 4, "zakat_only": false, "active": true }
```
A rule targets one cause **or** a category. `priority` 1 (normal) to 5 (urgent). For "where most needed", each active cause's share ∝ **priority × amount still needed**, capped at what it needs; if every cause is at its goal, the rest is shared by priority. `zakat_only` rules count only for zakat.

### POST /jobs/run-recurring (admin)
Creates this month's pending donation for every due recurring schedule. `{ "processed": 2, "failed": [] }`.

---

## Sprint 2 — people side (Person B: volunteers, notifications)

All ids are numbers. A **volunteer** is an NGO donor who has a skills profile and/or registers for events (the NGO has no volunteer role). Registration statuses (NGO `volunteer_registrations`): `registered` (applied) → `confirmed` (admin assigned) → `attended`, or `cancelled`.

**Skills** (fixed list, same in both apps): `medical, logistics, teaching, cooking, driving, fundraising, it, photography, general`.

### Events: changes
- `GET /events`, `GET /events/:id`: each event also has `requirements: [{ "skill": "medical", "slots": 2 }]`.
- `attending_volunteers` is kept equal to the number of `confirmed` + `attended` registrations.

### GET /volunteers/me · PUT /volunteers/me
```json
{ "skills": ["medical", "logistics"], "availability": "Weekends", "city": "Karachi" }
```
**Response:** `{ "profile": { "donor_id": 11, "skills": [...], "availability": "Weekends", "city": "Karachi" } }` (`profile: null` if never filled in). `city` is saved to the NGO `donors.city`. `400` unknown skill; `403` login without a donor profile.

### GET /volunteers/me/assignments
`{ "assignments": [ { "registration_id", "event_id", "title", "location", "event_date", "event_status", "status", "notes", "registered_at" } ] }`, latest event first.

### POST /events/:id/apply · DELETE /events/:id/apply
POST body `{ "notes"?: "After 2pm" }` → `201 { "registration": { "id", "event_id", "donor_id", "status": "registered", "notes", "registered_at" } }`. `409` already registered (a `cancelled` registration is reactivated instead). `400` event cancelled/completed. `404` event not found. DELETE (withdraw) sets the registration to `cancelled`.

### GET /volunteers (admin)
`{ "volunteers": [ { "donor_id", "user_id", "name", "email", "phone", "city", "skills": [], "availability" } ] }`.

### PUT /events/:id/requirements (admin)
`{ "requirements": [ { "skill": "medical", "slots": 2 } ] }` replaces the event's list. `slots` defaults to 1. **Response:** `{ "requirements": [...] }`.

### GET /events/:id/matches (admin)
```json
{
  "matches": [ { "donor_id": 11, "name": "Ayesha", "email", "phone", "city": "Karachi", "skills": ["medical"], "matched_skills": ["medical"], "city_match": true, "registered": true, "score": 15 } ],
  "requirements": [ { "skill": "medical", "slots": 2, "filled": 1, "full": false } ],
  "confirmed_count": 1,
  "max_volunteers": 20
}
```
**score = 10 × required skills they have + 3 if their city appears in the event location + 2 if they applied.** Highest first; confirmed/attended volunteers are left out. Candidates = everyone with a volunteer profile + everyone who applied to this event.

### GET /events/:id/registrations (admin)
`{ "registrations": [ { "id", "event_id", "donor_id", "name", "email", "phone", "skills", "status", "notes", "registered_at" } ] }`.

### POST /events/:id/assign (admin)
`{ "donor_id": 11 }` → `{ "registration": { ..., "status": "confirmed" }, "over_capacity": false }`. Creates the registration if they hadn't applied. Always allowed; `over_capacity: true` if the event was at `max_volunteers` or every slot for their matching skills was full. Notifies the volunteer (`volunteer_confirmed`). `409` already confirmed.

### PATCH /events/:id/registrations/:regId (admin)
`{ "status": "attended" | "cancelled" | "registered" | "confirmed" }` → `{ "registration" }`.

### Notifications
- `GET /notifications` → `{ "notifications": [ { "id", "title", "body", "donation_id", "event_id", "cause_id", "read_at": null, "created_at" } ], "unread_count": 3 }`, newest first (last 100). Logins without a donor profile get an empty list.
- `PATCH /notifications/:id/read` → `{ "notification" }` (`404` if it isn't yours).
- `PATCH /notifications/read-all` → `{ "updated": 3 }`.
- `POST /notifications/push-token` `{ "token": "ExponentPushToken[...]" }` → `{ "ok": true }`.

Stored in the NGO `notifications` table (read state in our `app_notification_reads`). Every notification is also sent as an Expo push to the user's devices, with `data: { type, notification_id, donation_id?, event_id?, cause_id? }`. Types: `donation_pledged`, `donation_confirmed`, `fund_utilized`, `volunteer_confirmed`, `event_reminder`.

### POST /jobs/event-reminders (admin)
Sends `event_reminder` to every **confirmed** volunteer of events dated today or tomorrow (Pakistan time). Anyone who already has a "Reminder…" notification for that event is skipped, so pressing it twice sends nothing new.
**Response:** `{ "sent": 3, "events": [ { "event_id", "title", "event_date", "sent": 3, "skipped": 0 } ] }`.
