-- Temporary table used to check the app can read from Supabase.
create table todos (
  id bigint generated always as identity primary key,
  title text not null
);
alter table todos enable row level security;
create policy "Anyone can read todos" on todos for select to anon, authenticated using (true);
revoke all on todos from anon, authenticated;
grant select on todos to anon, authenticated;
insert into todos (title) values ('Supabase is connected');
