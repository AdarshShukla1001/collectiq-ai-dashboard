-- Follows up on disputes and promises from before loans had their own table.

-- A call that went unanswered, or is still waiting, does not undo what the borrower said before.
with last_word as (
  select distinct on (loan_id) loan_id, call_outcome, ptp_date, ptp_amount
  from calls
  where loan_id is not null and attempts = 0 and call_outcome in ('ptp_confirmed','disputed')
  order by loan_id, coalesce(started_at, created_at) desc
)
update loans set
  status = case last_word.call_outcome when 'disputed' then 'disputed' else 'promised' end,
  promised_date = case when last_word.call_outcome = 'ptp_confirmed' then last_word.ptp_date end,
  promised_amount = case when last_word.call_outcome = 'ptp_confirmed' then last_word.ptp_amount end
from last_word
where last_word.loan_id = loans.id and loans.status = 'due' and loans.paid_at is null
  and not exists (select 1 from matters where matters.loan_id = loans.id);

-- A disputed loan is only called again once its complaint is solved, so each one needs a complaint.
with disputed as (
  select distinct on (loans.id) loans.id as loan_id, loans.contact_id, loans.borrower_name, loans.loan_account,
    calls.id as call_id, nullif(trim(calls.summary), '') as said
  from loans join calls on calls.loan_id = loans.id and calls.call_outcome = 'disputed'
  where loans.status = 'disputed'
    and not exists (select 1 from matters where matters.loan_id = loans.id)
  order by loans.id, coalesce(calls.started_at, calls.created_at) desc
), opened as (
  insert into matters (contact_id, title, type, stage, source, loan_id, loan_call_id, due_at, details)
  select contact_id, left(borrower_name || ' disputes loan ' || loan_account, 200), 'complaint', 'new', 'loan',
    loan_id, call_id, now() + interval '48 hours', jsonb_build_object('category', 'payment', 'wants', said)
  from disputed
  returning id, loan_id
)
insert into items (matter_id, kind, title, body)
select opened.id, 'task', 'Check the records for loan ' || disputed.loan_account || ' and find out why ' || disputed.borrower_name || ' disputes it', disputed.said
from opened join disputed using (loan_id);
