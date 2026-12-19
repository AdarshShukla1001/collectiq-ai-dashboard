-- Founder call assistant. The collections tables (campaigns, calls) are not touched.

create table contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  company text,
  relationship text not null default 'other'
    check (relationship in ('customer','investor','candidate','vendor','personal','other')),
  notes text,
  created_at timestamptz not null default now()
);

create table assistant_calls (
  id uuid primary key default gen_random_uuid(),
  bolna_call_id text unique,
  contact_id uuid references contacts(id) on delete set null,
  direction text not null check (direction in ('inbound','outbound')),
  -- Empty when an incoming caller hides their number.
  phone text,
  -- The name at the time of the call: who we rang, or what the caller said.
  caller_name text,
  goal text,
  questions text[] not null default '{}',
  status text not null default 'queued'
    check (status in ('queued','ringing','in_progress','completed','no_answer','failed')),
  caller_type text
    check (caller_type in ('customer','investor','candidate','vendor','sales_spam','personal','unclear')),
  urgency text check (urgency in ('urgent','today','can_wait','unclear')),
  result text check (result in ('done','partly','refused','call_back_later','unclear')),
  summary text,
  answer text,
  transcript text,
  duration_seconds integer,
  error_message text,
  started_at timestamptz,
  created_at timestamptz not null default now()
);

-- Everything a call leaves for the founder: payments, drafts, tasks and meetings.
create table items (
  id uuid primary key default gen_random_uuid(),
  call_id uuid references assistant_calls(id) on delete cascade,
  -- For a task, the person to call next. Empty when that person is not in contacts yet.
  contact_id uuid references contacts(id) on delete set null,
  kind text not null check (kind in ('payment','draft','task','meeting')),
  title text not null,
  body text,
  direction text check (direction in ('collect','pay')),
  amount numeric check (amount > 0),
  due_at timestamptz,
  status text not null default 'open' check (status in ('open','approved','done','dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Bolna reports the same call several times; this stops duplicates.
  unique (call_id, kind)
);

-- The task a call was approved from.
alter table assistant_calls
  add column source_item_id uuid references items(id) on delete set null;

-- Even if two approvals race, a task can only have one call under way.
create unique index assistant_calls_one_active_per_item on assistant_calls (source_item_id)
  where status in ('queued','ringing','in_progress');

create index assistant_calls_created_at_idx on assistant_calls (created_at desc);
create index assistant_calls_contact_id_idx on assistant_calls (contact_id);
create index items_status_created_at_idx on items (status, created_at desc);
create index items_contact_id_idx on items (contact_id);

-- Same rule as the collections tables: signed-in users only.
alter table contacts enable row level security;
alter table assistant_calls enable row level security;
alter table items enable row level security;

create policy "Signed-in users have full access" on contacts
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on assistant_calls
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on items
  for all to authenticated using (true) with check (true);

revoke all on contacts, assistant_calls, items from anon;
grant select, insert, update, delete on contacts, assistant_calls, items to authenticated, service_role;

alter publication supabase_realtime add table assistant_calls, items;
