-- Person B: extra tables for the people side (volunteers, notifications, push).
-- Run in YOUR OWN Supabase project (the "extras" database), NOT the NGO's.
-- In development (one test project for everything) run it in the test project.
-- The NGO database is never changed structurally: these tables only hold data
-- the website has no place for, and refer to NGO rows by their ids
-- (different database, so no foreign keys). Safe to re-run.
--
-- Already in the NGO database and used as they are:
--   volunteer_registrations (apply = registered, assign = confirmed)
--   notifications           (one row per donor message)
--   donors.city             (volunteer city)

-- Skills and availability of a volunteer (a volunteer is an NGO donor).
-- skills come from a fixed list: medical, logistics, teaching, cooking,
-- driving, fundraising, it, photography, general.
create table if not exists app_volunteer_profiles (
  donor_id      bigint primary key,            -- NGO donors.id
  skills        text[] not null default '{}',
  availability  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Skills an event needs, and how many volunteers with each skill.
create table if not exists app_event_requirements (
  event_id  bigint not null,                   -- NGO events.id
  skill     text   not null,
  slots     int    not null default 1 check (slots >= 1),
  primary key (event_id, skill)
);

-- Read state of NGO notifications (the NGO table has no read flag).
-- A row here = that notification has been read.
create table if not exists app_notification_reads (
  notification_id  bigint primary key,         -- NGO notifications.id
  read_at          timestamptz not null default now()
);

-- Expo push tokens, one row per device. A device that logs in as someone
-- else moves to that user.
create table if not exists app_push_tokens (
  expo_token  text primary key,
  user_id     bigint not null,                 -- NGO users.id
  updated_at  timestamptz not null default now()
);
create index if not exists app_push_tokens_user_idx on app_push_tokens (user_id);

-- Our tables are only reached with the service key from the backend.
-- Turn RLS on with no policies so the public anon key can't read them.
alter table app_volunteer_profiles enable row level security;
alter table app_event_requirements enable row level security;
alter table app_notification_reads enable row level security;
alter table app_push_tokens        enable row level security;
