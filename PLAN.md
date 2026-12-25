# Khidmat — 2-day finish plan (2 people)

Source of scope: Khidmat Proposal Form (Hamdard Haath), sections 2.1–2.2.

## 1. Proposal scope vs. what exists today

| Deliverable (proposal 2.2) | Status now | Gap to close |
|---|---|---|
| Mobile app (Android + iOS) for donors **and volunteers** | Donor flow only: login, causes, donate, my donations | Events, volunteer flow, donation types, tracking, notifications, profile |
| Web admin for donations, causes, events, **volunteers** | Causes, events, donations pages, simple dashboard | Volunteers page, allocation rules, fund-utilization entry, better dashboard |
| Donation management + **tracking** | One-time donations, always `completed` | Zakat + recurring, a "where did my money go" view |
| **Smart fund allocation** | Nothing | Rules engine + allocations table |
| **Volunteer management + skill-based assignment** | `volunteer` role exists, nothing else | Profiles with skills, event skill needs, match + assign |
| Event and cause management | Admin CRUD done | Events on mobile, volunteer sign-up |
| **Notifications** (donation confirmation, fund utilization, event reminders) | Nothing | Notifications table + in-app list + Expo push |
| Centralized DB with proper schema | Done for money side: backend runs on the NGO database's tables | Volunteer/notification side on NGO tables + extras DB (section 10) |
| Project report | Nothing | Design, architecture, ERD, implementation, testing, review of the existing system |
| **Testing results** (for the report) | No tests at all | Automated tests for allocation + key API routes, plus a manual end-to-end test table |
| **Final deployment** (schedule, week 12) | Backend on Render only | Web admin hosted (Vercel/Netlify free), Android APK (EAS free tier), iOS demo via Expo Go |
| Demo with sample data | Mobile demo mode only | Seed script against the real DB |
| Security (not in proposal, but required) | `POST /auth/signup` accepts `role: "admin"` from anyone | Done: signup always creates a donor; admins come from the NGO |

## 2. Key design decisions (agree on these first, 30 min, together)

1. **Apps never touch the DB directly.** Only `khidmat-backend` changes when the DB changes. Web and mobile keep calling the API in `API_CONTRACT.md`.
2. **A mapping layer for the existing DB.** Move all Supabase queries out of controllers into `src/repositories/*.js` (users, causes, events, donations). Each repository converts the website's table and column names into our API shapes. If the website's schema differs from ours, only these files change.
3. **We use the NGO database as it is and never change its structure** (see section 10). Data the NGO has no place for goes in `app_*` tables in **our own Supabase project** ("extras" DB), referring to NGO rows by id:
   - `app_allocation_rules` (id, name, cause_id or category, priority 1–5, zakat_only, active): Person A, `migrations/a_money.sql`
   - `app_volunteer_profiles` (donor_id, skills text[], availability): Person B
   - `app_event_requirements` (event_id, skill, slots): Person B
   - `app_notification_reads` (notification_id, read_at): Person B (the NGO `notifications` table has no read flag)
   - `app_push_tokens` (user_id, expo_token): Person B
4. **The app mirrors the website; smart allocation is an optional extra.** Default flow = the donor picks a cause and gives, exactly like the website. "Where most needed" is an optional choice on the donate screen (proposal requirement), and it only creates normal per-cause donations, so the website sees nothing unusual. **Smart allocation** (`khidmat-backend/src/services/allocation.js`): a chosen cause gets 100% (zakat only to zakat causes). "Where most needed" splits across active causes in proportion to `priority × (goal − raised)`, capped at what each needs; if all are at their goal, the rest is shared by priority. Each part is saved as **its own NGO donation row** (the NGO requires every donation to have a cause).
5. **Donation lifecycle = the NGO's statuses**: `pending` (given in the app) → `received` (admin confirms the money arrived; raised amount goes up) → `utilized` (spent). No payment gateway: say so in the report.
6. **Tracking = the NGO's expenses + donation_utilizations**: admin records an expense for a cause; the backend spends that cause's received donations on it, oldest first, and the donor sees exactly which expense used how much of their donation.
7. **Recurring** uses the NGO `recurring_donations` table; `POST /api/jobs/run-recurring` (admin button) creates the due donations.
8. **Notifications** use the NGO `notifications` table (per donor, with related donation/event/cause) + Expo push. Triggers: donation recorded, donation received, donation used by an expense, volunteer confirmed, event reminder.

## 3. Who does what: split by feature, not by layer

Each person owns whole features: the backend endpoint, the admin web page, the mobile screen, the tests, and that feature's part of the report. Both do backend, web and mobile work, and both end up with about the same amount.

| | **Person A: money side** | **Person B: people side** |
|---|---|---|
| Features | DB switch + auth, donations (one-time / zakat / recurring), smart allocation, tracking + fund utilization, admin dashboard | Events on mobile, volunteers + skill matching, notifications (in-app + push), app shell + profile, deployment |
| Backend | **Done:** repositories on NGO DB, signup fix, `app_allocation_rules`, `/donations/*` (incl. status, tracking, recurring), `/allocation-rules`, `/causes/:id/expenses`, `/jobs/run-recurring`. **Left:** `/stats` | NGO `volunteer_registrations` + `notifications`; extras `app_volunteer_profiles`, `app_event_requirements`, `app_notification_reads`, `app_push_tokens`, `/volunteers/*`, `/events/:id/apply,matches,assign`, `/notifications/*`, `/jobs/event-reminders`, `notify()` helper |
| Web admin | Allocation rules page, expense entry per cause, "Mark received" on Donations page, "Run recurring" button, dashboard charts | Volunteers page (list, skills, ranked matches per event, assign), event skill requirements on Events page, "Send reminders" button |
| Mobile | Donation screen (3 types, "where most needed"), tracking screen, my recurring donations | Bottom tab nav, events list/detail, become-a-volunteer form, apply, my assignments, notifications screen + badge, profile, push token registration |
| Tests | Allocation rules (zakat filter, priority, caps, leftover), donations + tracking | Auth/roles (signup can't make admin), volunteer matching, notifications |
| Deploy / data | Backend on Render, seed script for causes/donations | Web admin on Vercel/Netlify, Android APK (EAS), seed volunteers/events |
| Report | Architecture, ERD, existing-DB integration, allocation algorithm, donation/tracking implementation, API summary | Review of existing website, requirements, mobile app, volunteers + notifications implementation, deployment, testing results, limitations/future work |

**How to avoid overwriting each other:**
- Separate files per feature: each person has their own controller/route/repository files and their own SQL migration (`khidmat-backend/migrations/a_money.sql`, `b_people.sql`).
- Shared files have one owner. **B owns** `server.js` route registration, mobile `AppNavigator.jsx`, and web `App.jsx`/`Layout.jsx`. On Day 1 morning B adds placeholder routes/tabs for all of A's pages too, so A never needs to touch them.
- **A owns** the users, causes and donations repositories. A also moves the events queries into a repository during the Day 1 DB switch; after the 12:30 merge, **B owns** the events repository, controller and routes (B adds skill requirements there).
- `API_CONTRACT.md`: each person writes their own section.
- One cross-dependency: A's donation and utilization code calls B's `notify(userId, type, title, body)`. B ships that function (even if it only saves to the table) by **Day 1, 13:30**.
- Work on branches (`a/...`, `b/...`), merge to `main` at lunch and at the end of each day.

## 4. Day 1

| Time | Person A (money side) | Person B (people side) |
|---|---|---|
| 09:00–09:30 | **Together:** go through section 2, freeze the endpoints in `API_CONTRACT.md` (list in section 6) | same |
| 09:30–12:30 | **DB switch:** move all queries into repositories, connect to the existing DB, run current endpoints against it, handle login for existing website users (section 7). Fix signup so it can't create admins (remove `admin` from allowed roles) and create a test admin account for both of you. *If schema/access isn't ready: keep the current Supabase DB and swap later; nothing else waits on it.* | App shell: mobile bottom tabs (Home, Events, Donations, Notifications, Profile) and placeholder pages/routes for **both** people on web + mobile. `app_notifications` table + `notify()` helper. Mobile signup: let the user pick donor or volunteer. Merge at 12:30 |
| 13:30–15:30 | Migration `a_money.sql`. Allocation engine + new `POST /donations` (types, "where most needed", recurring schedule). Allocation tests | Migration `b_people.sql`. Volunteers API: profile, apply, admin list, ranked skill matches, assign (calls `notify()`). Events: required skills |
| 15:30–18:00 | `GET /donations/:id/tracking`, utilizations API (calls `notify()` for donors of that cause). Mobile donation screen with the 3 types | Mobile: events list/detail, become-a-volunteer form, apply, my assignments |
| 18:00–18:30 | Merge, deploy backend to Render, quick test of each other's endpoints | same |

**End of Day 1:** backend on the existing DB (or ready to swap). Donations, allocation, tracking and volunteer APIs are live. The core mobile screens for both sides work.

## 5. Day 2

| Time | Person A (money side) | Person B (people side) |
|---|---|---|
| 09:00–11:00 | Mobile: tracking screen + my recurring donations. `/jobs/run-recurring` | Push notifications: `expo-notifications`, token registration, Expo push sender inside `notify()`, notifications screen + badge, `/jobs/event-reminders` |
| 11:00–13:00 | Web: allocation rules page, fund utilization entry, "Run recurring" button | Web: volunteers page (matches + assign), event skill requirements, "Send reminders" button. Mobile profile screen |
| 13:00–14:30 | `/stats` + dashboard charts. Seed script for causes/donations (staging/test copy, **not** live NGO data). Donation/tracking tests | Seed volunteers/events. Auth/volunteer/notification tests. Deploy web admin (Vercel/Netlify), start Android APK build (`eas build -p android --profile preview`) |
| 14:30–16:00 | **Together:** end-to-end test with the script in section 8 on Android + iOS (Expo Go), fix bugs in your own features | same |
| 16:00–18:30 | Report (your sections in section 3), update your part of `API_CONTRACT.md`, README: backend setup | Report (your sections), update your part of `API_CONTRACT.md`, README: web/mobile run + deploy. Final merge |

## 6. New endpoints to add to the contract

```
Donations
POST   /donations                 body adds: type (one_time|zakat|recurring), cause_id optional (null = where most needed), interval (if recurring)
GET    /donations/:id/tracking    allocations + utilizations
GET    /donations/recurring/me    | DELETE /donations/recurring/:id
Allocation (admin)
GET/POST/PUT/DELETE /allocation-rules
Utilization
POST   /causes/:id/utilizations (admin) | GET /causes/:id/utilizations
Volunteers
GET/PUT /volunteers/me            profile (skills, availability, city)
POST   /events/:id/apply          | GET /volunteers/me/assignments
GET    /volunteers (admin)        | GET /events/:id/matches (admin, ranked by skill match)
POST   /events/:id/assign (admin) body: user_id
PUT    /events/:id/requirements (admin) body: requirements [{skill, slots}]
Notifications
GET    /notifications             | PATCH /notifications/:id/read | PATCH /notifications/read-all
POST   /notifications/push-token
Jobs (admin)
POST   /jobs/run-recurring        | POST /jobs/event-reminders
Dashboard (admin)
GET    /stats
```

## 7. Integrating the existing website's database: what we need

1. **DB type**: Supabase, plain Postgres, or MySQL/other. Postgres means we keep `@supabase/supabase-js` or switch to `pg`. MySQL means repositories use `mysql2`.
2. **Schema**: structure only (no data), e.g. `pg_dump --schema-only`, a table-editor screenshot, or the website's models/migrations. Especially: users/donors, campaigns/causes, events, donations, and the foreign keys between them.
3. **How website logins work**: Supabase Auth, or a password hash in a users table (bcrypt? Laravel? Django? WordPress?). Decides whether existing users can log into the app with the same password. If we can't verify their hashes, fall back to "first app login = set password via email".
4. **Access level**: read-only or read/write, and whether we may create the `app_*` tables (or a separate schema).
5. **A staging copy / test project** to develop and seed against. Do not test donations on live NGO data.
6. **Credentials**: put them only in `khidmat-backend/.env` and in Render's env settings. Never commit them or paste them in chat.

Note: the proposal (2.5) says "fresh implementation, existing website as reference". Using the website's DB changes that, so mention it to the supervisor (Aniq) and in the report.

## 8. Demo / test script (Day 2 afternoon)

1. Admin logs in on web → creates 2 causes (one zakat-eligible), 1 event needing "medical" + "logistics", 1 allocation rule.
2. Donor on mobile → zakat donation to "Where most needed" → only zakat causes receive money → notification arrives.
3. Admin adds a fund utilization → donor gets a notification → tracking screen shows it.
4. Donor sets up a recurring donation → admin clicks "Run recurring" → new donation appears.
5. Volunteer signs up with skills → applies to event → admin sees ranked matches → assigns → volunteer is notified → "Send reminders" → reminder arrives.
6. Dashboard numbers match.

## 9. Person B: start here

Everything Person B needs to work on her own. If something here conflicts with a table above, this section wins for B's work.

### 9.1 Setup (first 30 min of Day 1, or the night before)
**Mac users:** port 5000 is taken by macOS AirPlay Receiver, so the backend runs locally on **5001** (`PORT=5001` in `.env`).
1. `git clone https://github.com/mahaasimm1/khidmat` and work on a branch, e.g. `git checkout -b b/people`.
2. **Backend**: `cd khidmat-backend && npm install`. Copy `.env.example` to `.env` and fill it with the **test project** keys and `JWT_SECRET` you get from Person A privately; never commit them. Read section 10 first. `npm run dev`, then check http://localhost:5001/health.
3. **Web admin**: `cd web-admin && npm install && cp .env.example .env`, then set `VITE_API_URL=http://localhost:5001/api` (the example says 8000, but the backend runs on 5000). `npm run dev`.
4. **Mobile**: `cd mobile && npm install && cp .env.example .env`. Install **Expo Go** on your phone. `npx expo start` and scan the QR code. To use your local backend from the phone, set `EXPO_PUBLIC_API_URL=http://<your-laptop-LAN-IP>:5001/api` (not `localhost`). Set `EXPO_PUBLIC_DEMO_MODE=true` to build screens with fake data before the API is ready.
5. Log in to the web admin with the test admin from `migrations/dev_seed.sql` (signup can't create admins).
6. Copy the existing patterns: backend = `routes/x.routes.js` → `controllers/x.controller.js` (errors as `{ error: "..." }`, `authenticate` + `requireRole('admin')` from `middleware/auth.middleware.js`). Mobile = `src/api/x.js` using `apiRequest()` + `src/screens/...`. Web = `src/api/x.js` + `src/pages/X.jsx` wrapped in `<Layout>`.

### 9.2 Files B owns
- Backend: `src/server.js` (route registration), `src/services/notify.js`, `src/routes|controllers/{events,volunteers,notifications}.*`, `POST /event-reminders` in `src/routes/jobs.routes.js`, `src/repositories/events.repository.js` (already mapped to the NGO events table), new `src/repositories/{volunteers,notifications}.repository.js` (use `db` for NGO tables and `extras` for app_* tables, from `./_db`), `migrations/b_people.sql` (runs in the extras DB), `tests/{auth,volunteers,notifications}.test.js`.
- Web: `src/App.jsx`, `src/components/Layout.jsx`, `src/pages/Volunteers.jsx`, skill requirements on `src/pages/Events.jsx`, `vercel.json`.
- Mobile: `src/navigation/AppNavigator.jsx`, `screens/events/*`, `screens/volunteer/*`, `screens/notifications/*`, `screens/profile/*`, `src/api/{events,volunteers,notifications}.js`, `src/notifications/push.js`, `app.json`/`eas.json` changes, role picker on `SignupScreen.jsx`.
- **Placeholders for Person A** (Day 1 morning, so A never edits your files): register `/api/stats` in `server.js` with a stub route file returning 501 (`/api/allocation-rules` and `/api/jobs` are already registered by Person A). Add web routes + menu links for `/allocation-rules` and `/expenses`. Add mobile screens `Tracking` and `MyRecurring` (empty components A fills in), and a "My donations" entry under the Donations tab.

### 9.3 Volunteers
- **The NGO has no volunteer role.** Users are `donor` or `admin`. A volunteer is a donor who registers for events (NGO table `volunteer_registrations`: donor_id, event_id, status `registered | confirmed | attended | cancelled`, unique per donor+event). Skills/availability go in our `app_volunteer_profiles` (extras DB, keyed by `donor_id`); city comes from the NGO `donors.city`. Signup always creates a donor, so drop the role picker: add a "Become a volunteer" button in Profile that opens the skills form.
- **Apply = insert `volunteer_registrations` with status `registered`. Assign = set status `confirmed`.** Mark attended after the event. Events have `max_volunteers`; use it as the overall capacity.
- **Fixed skill list** (use it in both apps, so matching works): `medical, logistics, teaching, cooking, driving, fundraising, it, photography, general`.
- **Matching score** for `GET /events/:id/matches`: `score = 10 × (number of the event's required skills the volunteer has) + 3 if the volunteer's city appears in the event location + 2 if they registered for this event`. Leave out volunteers already confirmed, sort by score (highest first), and return `matched_skills` so the admin sees why someone ranks high. Explain this formula in the report.
- **Slots:** an event requirement is `{ skill, slots }`. On assign, if every slot for that volunteer's matched skills is full, still allow it, but show "over capacity" on the web page.

### 9.4 Endpoint shapes (B's part of `API_CONTRACT.md`)
```
All ids are numbers. Use users.donorIdForUser(req.user.id) to get the donor id.
GET  /volunteers/me                      -> { profile: { donor_id, skills[], availability, city } | null }
PUT  /volunteers/me   {skills[], availability, city}          -> { profile }   (city is saved to NGO donors.city)
POST /events/:id/apply  {notes?}         -> 201 { registration: { id, event_id, donor_id, status: "registered" } }   409 if already registered
GET  /volunteers/me/assignments          -> { assignments: [ { registration_id, event_id, title, location, event_date, status } ] }
GET  /volunteers                (admin)  -> { volunteers: [ { donor_id, user_id, name, email, phone, skills[], availability, city } ] }
PUT  /events/:id/requirements   (admin)  {requirements: [{skill, slots}]} -> { requirements }
GET  /events, /events/:id                -> each event now also has requirements: [{skill, slots}]
GET  /events/:id/matches        (admin)  -> { matches: [ { donor_id, name, skills[], matched_skills[], score, registered } ] }
POST /events/:id/assign         (admin)  {donor_id}  -> { registration: { ..., status: "confirmed" } }   + notify volunteer
PATCH /events/:id/registrations/:regId (admin) {status: attended|cancelled} -> { registration }
GET  /notifications                      -> { notifications: [ { id, title, body, donation_id, event_id, cause_id, read_at, created_at } ], unread_count }
PATCH /notifications/:id/read            -> { notification }
PATCH /notifications/read-all            -> { updated: n }
POST /notifications/push-token  {token}  -> { ok: true }
POST /jobs/event-reminders      (admin)  -> { sent: n }
```

### 9.5 Notifications
- **`notify(userId, type, title, body, data = {})`** in `src/services/notify.js` (Person A's code already calls it with exactly this signature): (1) look up the donor id for `userId` and insert into the **NGO `notifications` table** (`donor_id, title, message, related_donation_id = data.donation_id, related_event_id = data.event_id, related_cause_id = data.cause_id`); skip if the user has no donor profile, (2) if the user has rows in `app_push_tokens` (extras DB), POST to `https://exp.host/--/api/v2/push/send` with `{ to, title, body, data }` (free, no API key). A push failure must never break the request that called it: catch and log.
- **Types** (not stored: the NGO table has no type column; use them for push `data` only): `donation_pledged`, `donation_confirmed`, `fund_utilized` (Person A calls these), `volunteer_confirmed`, `event_reminder` (yours). Read state lives in `app_notification_reads`.
- **Day 1, 13:30 deadline:** `notify()` must exist and save to the table by then (push can come on Day 2), because Person A calls it.
- **Event reminders job:** add `POST /event-reminders` to `src/routes/jobs.routes.js` (Person A created the file). Find events whose `event_date` is today or tomorrow, send `event_reminder` to every `confirmed` volunteer, and skip anyone who already has a notification with that `related_event_id` and a title starting "Reminder", so clicking the button twice doesn't send twice.
- **Mobile push:** use `expo-notifications`. Ask permission after login, get the token with `getExpoPushTokenAsync({ projectId })` (the projectId comes from running `eas init` once), and send it to `/notifications/push-token`. Note: **Expo Go on Android no longer supports push notifications** (since SDK 53; you're on SDK 54). Test push on an iPhone with Expo Go or on the Android APK from EAS. The in-app notifications list works everywhere, so the demo never depends on push.
- **Notifications tab:** a list, newest first, unread in bold, tapping marks it as read and opens the related screen (event or donation tracking). Show a badge with `unread_count` on the tab, refreshed when the app comes to the foreground.

### 9.6 Deployment
- **Web admin on Vercel** (free): import the GitHub repo, set the root directory to `web-admin`, set the env var `VITE_API_URL=https://khidmat-backend-3wia.onrender.com/api`. Add `web-admin/vercel.json` with `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` so page refreshes work.
- **Android APK** (EAS free tier, needs a free Expo account you create yourself): `npm i -g eas-cli`, `eas login`, `eas init`, `eas build:configure`. In `eas.json` set the `preview` profile to `"android": { "buildType": "apk" }` and add `EXPO_PUBLIC_API_URL` under `env`. Then run `eas build -p android --profile preview`. Builds can take 20+ minutes in the queue, so **start it by 13:00 on Day 2**.
- The backend on Render may "sleep" on the free plan. Open `/health` a minute before the demo.

### 9.7 Tests
- Tests use Node's built-in test runner (`node --test`, already set up: `npm test`). See `tests/allocation.test.js` for the style. Add `supertest` as a dev dependency if you want to call routes in tests.
- Split `server.js` into `app.js` (builds and exports the Express app) and `server.js` (only calls `app.listen`), so tests can import the app without starting a server.
- Full API flow test: `tests/e2e/api.e2e.mjs` (Person A's money side) runs against a fresh test DB; add your volunteer/notification steps in the same style.
- Your tests: donor gets 403 on admin routes; matching score order; apply twice gives 409; reminders job doesn't send twice; notify saves a row even if push fails.
- Run tests against the test DB / staging copy, never the NGO's live data. Save the output for the report's testing section.

### 9.8 Report
Use one shared Google Doc. Each person writes the sections listed for them in section 3. B also puts together the testing results (both people's test output + the section 8 demo checklist with pass/fail) and adds screenshots of the mobile app and the web admin.

### 9.9 Talking to Person A
- Post on WhatsApp whenever one of your endpoints is live, and when `notify()` and the `app.js` split are merged.
- If you need a change in a file A owns (or A needs one in yours), ask; don't edit it yourself.
- Merge times: Day 1 12:30 and 18:00, Day 2 lunch and 18:00.

## 10. The NGO database: how we use it (read before writing any query)

**Rule: we never change the NGO database's structure.** We only insert/update rows the same way the website does. Our extra data lives in our own Supabase project.

### Three databases
| | What | Where its keys go |
|---|---|---|
| **NGO (live)** | Real donors and donations. Only used at the very end, with the NGO's OK. | Render env vars only |
| **Test project** (new free Supabase project) | Exact copy of the NGO structure (`migrations/ngo_schema_copy.sql`) + our app tables + test data (`dev_seed.sql`). **All development and demos-in-progress run here.** | `khidmat-backend/.env` as `SUPABASE_*`; leave `EXTRA_*` empty |
| **Extras** (our existing Supabase project) | Only `app_*` tables, in production. | `EXTRA_SUPABASE_*` on Render |

### NGO tables (all ids are bigint numbers)
- `users` (email, password_hash, role `donor|admin`) → `donors` / `admins` (first_name, last_name, phone; donors also email, city, type_donor `guest|registered`), 1-to-1 by user_id.
- `causes` (goal_amount, raised_amount, status `active|completed|paused`, category, donation_type free text, image_url, video_url) + `cause_updates`.
- `donations` (donor_id, cause_id **required**, amount, donation_type `zakat|sadaqah|general`, status `pending|received|utilized`, notes, donated_at).
- `recurring_donations` (donor_id, cause_id nullable, amount, donation_type, next_charge_date, is_active).
- `events` (event_type, event_date **date**, location, max_volunteers, attending_volunteers, status, image_url) + `volunteer_registrations`.
- `expenses` (cause_id/event_id, vendor_name, purpose, amount, ntn_number, payment_date) + `donation_utilizations` (donation_id, expense_id, utilized_amount, utilization_date, proof_url, created_by → admins.id).
- `notifications` (donor_id, title, message, related_donation_id / related_event_id / related_cause_id). No read flag, no type.
- Storage buckets: `cause-images`, `donation-receipts`.

### What the NGO data told us (check query, 2026-12-25) and how the code follows it
1. **Logins use Supabase Auth.** `users.password_hash` is only a label: `managed_by_supabase_auth` (real account, 7), `guest_donor` (donated without an account, 4), `guest_volunteer` (volunteered without an account, 3). The backend logs in through Supabase Auth and signs people up the same way (Auth account + users + donors). Guest emails can't sign up in the app: they get "contact the NGO to activate it". Code: `src/services/passwords.js`.
2. **Cause donation types** are `Both` (zakat + regular) and `Regular Donation` (no zakat); `Zakat` = zakat only. Categories are capitalised (`Emergency`, `Food`, `Healthcare`); allocation rules match them case-insensitively. Code: `src/repositories/causes.repository.js`.
3. **All 12 website donations are `received` or `utilized`; none `pending`.** `raised_amount` equals the sum of all donations. App donations start as `pending` because the app takes no payment; an admin marks them received, and only then they count in `raised_amount` (switch: `RAISED_COUNTS_WHEN` in `src/services/donations.service.js`). **Still to confirm with Aniq:** how website donors pay and who marks donations received, and whether expenses are linked to donations by hand.
4. **Test admin** in the test project: `node scripts/create-admin.js <email> <password> <first> <last>` (Supabase Auth login, like the website).
5. **Security warning for the NGO:** every table has Row Level Security **off**. If their website uses the public key in the browser, anyone can read and change all donor data. Tell them; it's their fix, not ours.

### Going live (end of Day 2, only with the NGO's written OK)
1. Run `a_money.sql` and `b_people.sql` in the **extras** project (never in the NGO DB).
2. On Render set: `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` = NGO project, `EXTRA_SUPABASE_URL` / `EXTRA_SUPABASE_SERVICE_KEY` = extras project, `JWT_SECRET`.
3. Redeploy, log in with a real admin account, make one small real test donation and delete it with the NGO watching.

## 11. Check queries to run on the NGO database (read-only, no personal data)

Run in the NGO's Supabase SQL Editor and send the result to Person A:

```sql
select 'password_format' as what, left(password_hash, 4) as value, count(*) from users group by 2
union all select 'role', role::text, count(*) from users group by 2
union all select 'cause.donation_type', coalesce(donation_type, 'NULL'), count(*) from causes group by 2
union all select 'cause.category', coalesce(category, 'NULL'), count(*) from causes group by 2
union all select 'donation.status', status::text, count(*) from donations group by 2
union all select 'donation.type', donation_type::text, count(*) from donations group by 2
union all select 'donor.type', type_donor::text, count(*) from donors group by 2
union all select 'auth_emails_also_in_users', 'x', count(*) from auth.users a join public.users u on lower(u.email) = lower(a.email)
union all select 'raised_equals_received+utilized', (c.raised_amount = coalesce(s.t, 0))::text, count(*)
  from causes c left join (select cause_id, sum(amount) t from donations where status in ('received','utilized') group by 1) s on s.cause_id = c.id group by 2
union all select 'raised_equals_all_donations', (c.raised_amount = coalesce(s.t, 0))::text, count(*)
  from causes c left join (select cause_id, sum(amount) t from donations group by 1) s on s.cause_id = c.id group by 2
order by 1, 2;
```
