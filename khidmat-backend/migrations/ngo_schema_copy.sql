-- Exact copy of the NGO website's database STRUCTURE (no data), taken from
-- their Supabase on 2026-12-25. Run this in a NEW, EMPTY Supabase project
-- that you use for development and testing.
--
-- NEVER run this on the NGO's real database: it already has these tables.

create type cause_status     as enum ('active', 'completed', 'paused');
create type donation_status  as enum ('pending', 'received', 'utilized');
create type donation_type    as enum ('zakat', 'sadaqah', 'general');
create type donor_type       as enum ('guest', 'registered');
create type event_status     as enum ('upcoming', 'ongoing', 'completed', 'cancelled', 'Scheduled');
create type event_type       as enum ('charity_drive', 'iftar', 'distribution', 'Fundraising', 'other', 'Community Service');
create type user_role        as enum ('donor', 'admin');
create type volunteer_status as enum ('registered', 'confirmed', 'attended', 'cancelled');

create table users (
  id            bigserial primary key,
  email         varchar not null unique,
  password_hash varchar not null,
  role          user_role not null default 'donor'
);

create table admins (
  id         bigserial primary key,
  user_id    bigint not null unique references users(id),
  first_name varchar not null,
  last_name  varchar not null,
  phone      varchar
);

create table donors (
  id         bigserial primary key,
  user_id    bigint not null unique references users(id),
  first_name varchar not null,
  last_name  varchar not null,
  phone      varchar,
  email      varchar,
  city       varchar,
  type_donor donor_type not null default 'guest'
);

create table causes (
  id            bigserial primary key,
  title         varchar not null,
  description   text,
  video_url     varchar,
  image_url     varchar,
  goal_amount   numeric,
  raised_amount numeric not null default 0,
  status        cause_status not null default 'active',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz,
  category      varchar,
  donation_type varchar,
  social_links  text
);

create table cause_updates (
  id         bigserial primary key,
  cause_id   bigint not null references causes(id),
  date       date not null,
  message    text not null,
  created_at timestamptz default now()
);

create table donations (
  id            bigserial primary key,
  donor_id      bigint not null references donors(id),
  cause_id      bigint not null references causes(id),
  amount        numeric not null,
  donation_type donation_type not null,
  status        donation_status not null default 'pending',
  notes         text,
  donated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz
);

create table recurring_donations (
  id               bigserial primary key,
  donor_id         bigint not null references donors(id),
  cause_id         bigint references causes(id),
  amount           numeric not null,
  donation_type    donation_type not null,
  next_charge_date date,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz
);

create table events (
  id                   bigserial primary key,
  title                varchar not null,
  description          text,
  event_type           event_type not null,
  location             varchar,
  event_date           date not null,
  attending_volunteers integer,
  max_volunteers       integer,
  image_url            varchar,
  status               event_status not null default 'upcoming',
  created_at           timestamptz not null default now(),
  updated_at           timestamptz
);

create table volunteer_registrations (
  id            bigserial primary key,
  donor_id      bigint not null references donors(id),
  event_id      bigint not null references events(id),
  status        volunteer_status not null default 'registered',
  notes         text,
  registered_at timestamptz not null default now(),
  constraint volunteer_registrations_unique_donor_event unique (donor_id, event_id)
);

create table expenses (
  id           bigserial primary key,
  cause_id     bigint references causes(id),
  event_id     bigint references events(id),
  vendor_name  varchar not null,
  purpose      varchar not null,
  amount       numeric not null,
  ntn_number   bigint,
  payment_date date not null,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz
);

create table donation_utilizations (
  id               bigserial primary key,
  donation_id      bigint not null references donations(id),
  expense_id       bigint references expenses(id),
  description      text not null,
  utilized_amount  numeric not null,
  utilization_date date not null,
  proof_url        varchar,
  created_by       bigint references admins(id),
  created_at       timestamptz not null default now()
);

create table notifications (
  id                  bigserial primary key,
  donor_id            bigint not null references donors(id),
  title               varchar not null,
  message             text not null,
  related_donation_id bigint references donations(id),
  related_event_id    bigint references events(id),
  related_cause_id    bigint references causes(id),
  created_at          timestamptz not null default now()
);
