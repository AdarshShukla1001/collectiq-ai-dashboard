-- Turns the assistant into a call-based CRM: matters, promises and founder campaigns.
-- Only adds tables and columns; nothing existing is removed.

-- One thing in progress with one person, such as "Late order of 500 cups".
-- Its status is worked out from its calls and items, so only "closed by hand" is stored.
create table matters (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references contacts(id) on delete set null,
  title text not null check (length(trim(title)) > 0),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

-- The same question put to a group of people, one call each.
create table call_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  goal text not null check (length(trim(goal)) > 0),
  questions text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','running','paused','completed')),
  created_at timestamptz not null default now()
);

create table campaign_contacts (
  campaign_id uuid not null references call_campaigns(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  primary key (campaign_id, contact_id)
);

alter table assistant_calls
  add column matter_id uuid references matters(id) on delete set null,
  add column campaign_id uuid references call_campaigns(id) on delete set null;

alter table items add column matter_id uuid references matters(id) on delete set null;

-- A promise is something the other person said they would do by a date.
alter table items drop constraint items_kind_check;
alter table items add constraint items_kind_check
  check (kind in ('payment','draft','task','meeting','promise'));

-- "broken": a promise that was not kept. It stays on record for the person.
alter table items drop constraint items_status_check;
alter table items add constraint items_status_check
  check (status in ('open','approved','done','dismissed','broken'));

-- One call per person per campaign, unless the last one went unanswered or failed.
create unique index assistant_calls_one_per_campaign_contact on assistant_calls (campaign_id, contact_id)
  where campaign_id is not null and status in ('queued','ringing','in_progress','completed');

create index matters_contact_id_idx on matters (contact_id);
create index assistant_calls_matter_id_idx on assistant_calls (matter_id);
create index items_matter_id_idx on items (matter_id);
create index campaign_contacts_contact_id_idx on campaign_contacts (contact_id);

alter table matters enable row level security;
alter table call_campaigns enable row level security;
alter table campaign_contacts enable row level security;

create policy "Signed-in users have full access" on matters
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on call_campaigns
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on campaign_contacts
  for all to authenticated using (true) with check (true);

revoke all on matters, call_campaigns, campaign_contacts from anon;
grant select, insert, update, delete on matters, call_campaigns, campaign_contacts to authenticated, service_role;

alter publication supabase_realtime add table matters, call_campaigns;
