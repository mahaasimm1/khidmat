-- Person A: extra tables for the money side.
-- Run in YOUR OWN Supabase project (the "extras" database), NOT the NGO's.
-- The NGO's database is never changed structurally: these tables only hold
-- data the website has no place for, and refer to NGO rows by their ids.
-- Safe to re-run.
--
-- Everything else the money side needs already exists in the NGO database:
--   donations, recurring_donations, expenses, donation_utilizations, notifications.

-- Rules the allocation engine uses for "where most needed" donations.
-- A rule targets one cause (cause_id = NGO causes.id) OR every cause in a category.
-- priority: 1 (normal) to 5 (urgent). A cause's share is proportional to
--           priority x amount still needed. Causes with no rule have priority 1.
-- zakat_only: the rule only applies to zakat donations.
create table if not exists app_allocation_rules (
  id          bigserial primary key,
  name        text not null,
  cause_id    bigint,          -- NGO causes.id (different database, so no foreign key)
  category    text,
  priority    int  not null default 1 check (priority between 1 and 5),
  zakat_only  boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (cause_id is not null or category is not null)
);
