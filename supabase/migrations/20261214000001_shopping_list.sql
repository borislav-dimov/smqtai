-- Shopping list. A row belongs to a known product when lower(name) equals receipt_items.name_normalized.
create table public.shopping_items (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 300),
  done       boolean not null default false,
  created_at timestamptz not null default now()
);
create index shopping_items_owner_idx on public.shopping_items (owner_id, created_at);

alter table public.shopping_items enable row level security;
create policy "own rows" on public.shopping_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.shopping_items from anon;
grant select, insert, update, delete on public.shopping_items to authenticated;
