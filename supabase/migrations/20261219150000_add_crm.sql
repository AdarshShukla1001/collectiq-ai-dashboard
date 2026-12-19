-- Turns the app into a call-based CRM: loans, complaints, leads and campaigns that run on
-- the server. Adds tables and columns only; no existing row is deleted.

alter table contacts
  -- Checked on the server before every call.
  add column do_not_call boolean not null default false;
alter table contacts drop constraint contacts_relationship_check;
alter table contacts add constraint contacts_relationship_check
  check (relationship in ('customer','lead','investor','candidate','vendor','personal','other'));

-- One row per loan, however many times the borrower is called about it.
create table loans (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references contacts(id) on delete set null,
  loan_account text not null unique check (length(trim(loan_account)) > 0),
  borrower_name text not null,
  overdue_amount numeric not null check (overdue_amount >= 0),
  due_date date not null,
  language text,
  bucket text,
  -- "disputed" stops reminder calls until the complaint about it is solved.
  status text not null default 'due' check (status in ('due','promised','paid','disputed')),
  promised_date date,
  promised_amount numeric,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

alter table calls
  add column loan_id uuid references loans(id) on delete set null,
  add column contact_id uuid references contacts(id) on delete set null,
  add column attempts integer not null default 0,
  add column next_try_at timestamptz not null default 'epoch',
  add column error_message text;
alter table calls drop constraint calls_call_status_check;
alter table calls add constraint calls_call_status_check
  check (call_status in ('queued','initiated','calling','completed','failed','no_answer','skipped'));

-- Two campaigns cannot ring the same borrower about the same loan at once. Calls made
-- before this migration have no attempts, so they are left out.
create unique index calls_one_active_per_loan on calls (loan_id)
  where call_status in ('initiated','calling') and attempts > 0;

alter table campaigns add column last_error text;

-- A matter is now a case: something general, a complaint, or a lead.
alter table matters
  add column type text not null default 'general' check (type in ('general','complaint','lead')),
  add column stage text not null default 'open',
  add column priority text not null default 'normal' check (priority in ('urgent','normal','low')),
  add column due_at timestamptz,
  add column source text not null default 'call' check (source in ('call','form','csv','loan')),
  add column loan_id uuid references loans(id) on delete set null,
  -- The loan call a complaint came from. Unique, as Bolna reports a call several times.
  add column loan_call_id uuid unique references calls(id) on delete set null,
  -- Fields only one type needs, such as a complaint's category or a lead's budget.
  add column details jsonb not null default '{}';
alter table matters add constraint matters_stage_check check (
  (type = 'general' and stage in ('open','closed'))
  or (type = 'complaint' and stage in ('new','working','checking','solved'))
  or (type = 'lead' and stage in ('new','contacted','qualified','meeting','won','lost'))
);

-- "check_solved": a call that asks the customer whether their complaint is solved.
alter table items add column purpose text check (purpose in ('check_solved'));
alter table assistant_calls add column purpose text check (purpose in ('check_solved'));
create unique index assistant_calls_one_check_per_matter on assistant_calls (matter_id)
  where purpose = 'check_solved' and status in ('queued','ringing','in_progress');

alter table call_campaigns
  add column type text not null default 'general' check (type in ('general','lead','feedback')),
  add column started_at timestamptz,
  add column last_error text;

create index loans_contact_id_idx on loans (contact_id);
create index loans_status_idx on loans (status);
create index calls_loan_id_idx on calls (loan_id);
create index calls_contact_id_idx on calls (contact_id);
create index calls_campaign_status_idx on calls (campaign_id, call_status);
create index calls_bolna_call_id_idx on calls (bolna_call_id);
create index matters_type_stage_idx on matters (type, stage);
create index matters_loan_id_idx on matters (loan_id);

alter table loans enable row level security;
create policy "Signed-in users have full access" on loans
  for all to authenticated using (true) with check (true);
revoke all on loans from anon;
grant select, insert, update, delete on loans to authenticated, service_role;

-- Bring in borrowers uploaded before loans existed. Numbers that are not Indian mobiles
-- are left without a contact.
create temporary table old_calls on commit drop as
select id, trim(loan_account) as account, trim(borrower_name) as name, overdue_amount, due_date, language, bucket,
  call_outcome, ptp_date, ptp_amount, created_at,
  (select '+91' || m[1] from regexp_match(regexp_replace(phone_number, '\D', '', 'g'), '^(?:0|91)?([6-9][0-9]{9})$') m) as phone
from calls;

insert into contacts (name, phone, relationship)
select distinct on (phone) name, phone, 'customer' from old_calls
where phone is not null and name <> '' order by phone, created_at desc
on conflict (phone) do nothing;

insert into loans (contact_id, loan_account, borrower_name, overdue_amount, due_date, language, bucket, status, promised_date, promised_amount)
select distinct on (o.account) c.id, o.account, o.name, greatest(o.overdue_amount, 0), o.due_date, o.language, o.bucket,
  case o.call_outcome when 'ptp_confirmed' then 'promised' when 'disputed' then 'disputed' else 'due' end,
  case when o.call_outcome = 'ptp_confirmed' then o.ptp_date end,
  case when o.call_outcome = 'ptp_confirmed' then o.ptp_amount end
from old_calls o left join contacts c on c.phone = o.phone
where o.account <> '' order by o.account, o.created_at desc;

update calls set loan_id = loans.id, contact_id = loans.contact_id
from loans where loans.loan_account = trim(calls.loan_account);

-- Live updates, skipping any table that already has them.
do $$
declare name text;
begin
  foreach name in array array['loans','campaigns','contacts'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = name) then
      execute format('alter publication supabase_realtime add table public.%I', name);
    end if;
  end loop;
end $$;
