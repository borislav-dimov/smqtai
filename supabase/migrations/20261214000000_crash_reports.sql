-- App errors, written by the app and read by the developer in the dashboard. Holds no receipt data:
-- the app removes numbers and emails from the text first. Users can add rows but never read them.
create table public.crash_reports (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message     text not null check (char_length(message) <= 300),
  stack       text not null default '' check (char_length(stack) <= 3000),
  fatal       boolean not null,
  app_version text not null check (char_length(app_version) <= 20),
  platform    text not null check (char_length(platform) <= 40),
  created_at  timestamptz not null default now()
);
create index crash_reports_owner on public.crash_reports (owner_id);

alter table public.crash_reports enable row level security;
create policy "own crashes: insert" on public.crash_reports for insert to authenticated with check (owner_id = (select auth.uid()));

revoke all on public.crash_reports from anon, authenticated;
grant insert on public.crash_reports to authenticated;
