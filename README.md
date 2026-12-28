# Khidmat

A donation, volunteer and event management system for the NGO Hamdard Haath. It has three parts that share one backend:

| Folder | What it is | Built with | Deployed at |
|---|---|---|---|
| [`khidmat-backend/`](khidmat-backend) | REST API | Node.js, Express, Supabase (Postgres) | https://khidmat-backend-3wia.onrender.com |
| [`web-admin/`](web-admin) | Admin website for NGO staff | React, Vite | https://khidmat-admin.vercel.app |
| [`mobile/`](mobile) | App for donors and volunteers (Android, iOS) | React Native, Expo SDK 54 | Android APK via EAS; iOS through Expo Go |

The full endpoint list is in [`API_CONTRACT.md`](API_CONTRACT.md).

## Features

**Donors (mobile app)**
- Browse causes and donate as general, zakat or sadaqah, to a chosen cause or "where most needed".
- Set up monthly donations.
- Track each donation from pledged to received to spent, including the expense that used it.

**Volunteers (mobile app)**
- Add skills and availability, see upcoming events and the skills each one needs.
- Apply to events, withdraw, and follow the status (applied, confirmed, attended).

**Everyone (mobile app)**
- Notifications in the app, with an unread badge, and as push notifications on phones that support them.

**NGO staff (web admin)**
- Manage causes, events, donations and allocation rules.
- Confirm that donation money was received, record expenses per cause, and run the monthly donations.
- See volunteers ranked for each event by skill match, assign them, mark attendance and send event reminders.
- Dashboard with totals, donation types, monthly figures and progress per cause.

## How it works

- **Only the backend talks to the database.** The web admin and the mobile app call the API.
- **The NGO's existing database is used as it is.** The backend reads and writes the NGO website's tables (`users`, `donors`, `causes`, `donations`, `events`, `volunteer_registrations`, `notifications`, `expenses`, ...) and never changes their structure. All database access goes through `khidmat-backend/src/repositories/`, which converts the NGO's table and column names into the API's shapes.
- **Extra data lives in a separate "extras" database.** Data the NGO database has no place for goes in `app_*` tables in a separate Supabase project:
  - `app_allocation_rules`
  - `app_volunteer_profiles`
  - `app_event_requirements`
  - `app_notification_reads`
  - `app_push_tokens`

  In development, both databases can be the same test project.
- **Logins work like the NGO website:** passwords are checked by Supabase Auth. The backend issues its own JWT (valid for 7 days). App signups always create a donor; admin accounts come from the NGO.

### Smart allocation

When a donor chooses "where most needed", the amount is split across active causes in proportion to **priority × (goal − raised)**, and no cause gets more than it still needs. Zakat goes only to zakat-eligible causes. If every cause has reached its goal, the money is shared by priority instead. Each share is saved as its own donation row, because the NGO requires every donation to have a cause. The code is in `khidmat-backend/src/services/allocation.js`.

### Donation lifecycle

1. `pending`: the donor gives in the app.
2. `received`: an admin confirms the money arrived, and the cause's raised amount goes up.
3. `utilized`: the money has been spent. When an admin records an expense, the cause's received donations are spent on it oldest first, and each donor is notified.

There is no payment gateway: the NGO confirms payments by hand.

### Volunteer matching

For each event the backend ranks volunteers with this score:

`score = 10 × (event skills the volunteer has) + 3 (their city is in the event location) + 2 (they applied)`

Volunteers who are already confirmed are left out. Skills come from a fixed list:

`medical, logistics, teaching, cooking, driving, fundraising, it, photography, general`

### Notifications

`notify()` (in `khidmat-backend/src/services/notify.js`) saves a row in the NGO `notifications` table and sends an Expo push notification. A failed push never breaks the action that triggered it. Notifications are sent when:
- a donation is recorded
- a donation is marked received
- a donation is spent on an expense
- a volunteer is confirmed for an event
- an event reminder goes out

## Running it locally

You need Node.js 22 or later, and a Supabase project for development. **Never develop or test against the NGO's live database.**

### 1. Database (test project)

In your test project's Supabase SQL Editor, run these files from `khidmat-backend/migrations/` in this order:

1. `ngo_schema_copy.sql`: the NGO's table structure
2. `a_money.sql`: allocation rules
3. `b_people.sql`: volunteers, event requirements, notification reads, push tokens
4. `dev_seed.sql`: test causes and events

### 2. Backend

```bash
cd khidmat-backend
npm install
cp .env.example .env
```

Fill in `.env`:

```
SUPABASE_URL=<test project URL>
SUPABASE_SERVICE_KEY=<test project service_role key>
EXTRA_SUPABASE_URL=           # empty in development (uses the same project)
EXTRA_SUPABASE_SERVICE_KEY=
JWT_SECRET=<long random string>
PORT=5000
```

Create the test accounts, then start the server:

```bash
node scripts/create-admin.js admin@test.local admin123 Test Admin
node scripts/seed-people.js --yes      # volunteer1..4@test.local / volunteer123, skills, event requirements
npm run dev                            # http://localhost:5000/health
```

### 3. Web admin

```bash
cd web-admin
npm install
echo "VITE_API_URL=http://localhost:5000/api" > .env
npm run dev
```

Log in with the admin account. Signup can't create admins.

### 4. Mobile app

```bash
cd mobile
npm install
echo "EXPO_PUBLIC_API_URL=http://<your laptop's LAN IP>:5000/api" > .env
npx expo start
```

Scan the QR code with Expo Go. Use your laptop's LAN IP, not `localhost`, so the phone can reach it. Add `EXPO_PUBLIC_DEMO_MODE=true` to run the app with fake data and no backend.

## Tests

```bash
cd khidmat-backend
npm test
```

This runs 52 unit tests with Node's built-in test runner. They need no database and cover:
- allocation rules
- input validation
- dashboard stats
- roles and permissions
- volunteer matching and capacity
- notifications and event reminders

The end-to-end API tests run against a running backend on the **test** database. They create their own data and are safe to repeat:

```bash
API_URL=http://localhost:5000/api ADMIN_EMAIL=admin@test.local ADMIN_PASSWORD=admin123 node tests/e2e/api.e2e.mjs      # donations side (31 checks)
API_URL=http://localhost:5000/api ADMIN_EMAIL=admin@test.local ADMIN_PASSWORD=admin123 node tests/e2e/people.e2e.mjs   # volunteers + notifications (33 checks)
```

In PowerShell, set the variables first: `$env:API_URL="http://localhost:5000/api"; node tests/e2e/people.e2e.mjs`.

## Deployment

### Backend (Render)

The backend is a Node web service with root directory `khidmat-backend`, start command `npm start`, and health check path `/health`. Set these environment variables:

| Variable | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | the core database (test project until the NGO approves going live) |
| `EXTRA_SUPABASE_URL`, `EXTRA_SUPABASE_SERVICE_KEY` | the extras database (leave empty to use the core one) |
| `JWT_SECRET` | a long random string |

The free plan sleeps when idle. Open `/health` a minute before a demo.

### Web admin (Vercel)

Deploy from `web-admin/`:

```bash
vercel --prod --build-env VITE_API_URL=https://khidmat-backend-3wia.onrender.com/api
```

`vercel.json` makes page refreshes work on every route.

### Android APK (EAS)

```bash
cd mobile
eas build -p android --profile preview
```

The `preview` profile in `eas.json` builds an installable APK on Node 22, pointing at the Render backend. `.easignore` makes sure `package-lock.json` is uploaded, so the build installs exactly the tested package versions.

### Push notifications

Push notifications need the EAS `projectId` in `app.json`. They work in the APK and in Expo Go on iOS, but not in Expo Go on Android. The in-app notifications list works everywhere.

## Going live on the NGO database

Only do this with the NGO's written approval.

1. Run `a_money.sql` and `b_people.sql` in the **extras** project, never in the NGO database.
2. On Render, set `SUPABASE_*` to the NGO project and `EXTRA_SUPABASE_*` to the extras project, then redeploy.
3. Log in with a real admin account. Make one small test donation with the NGO watching, then delete it.

## Security notes

- Secrets live only in `.env` files (git-ignored) and in Render's settings. Never commit them.
- App signup always creates a donor; admin-only routes return `403` for everyone else.
- `b_people.sql` turns on Row Level Security for its `app_*` tables, so only the backend's service key can reach them.
- The NGO's own tables have Row Level Security off. If the NGO website uses the public anon key in the browser, anyone could read and change donor data. Tell the NGO about this; fixing it is on their side.

## Known limitations

- There is no payment gateway; received payments are confirmed by an admin.
- Monthly donations run when an admin clicks **Run recurring**, not on a timer. The same goes for event reminders and **Send reminders**.
- Push notifications don't work in Expo Go on Android; use the APK.
