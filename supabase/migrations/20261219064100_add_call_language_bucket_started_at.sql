-- Borrower details from the uploaded file, plus when the call was actually placed
-- (created_at is only when the borrower was uploaded).
alter table calls
  add column language text,
  add column bucket text,
  add column started_at timestamptz;
