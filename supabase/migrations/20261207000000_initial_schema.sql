-- смятай. initial schema: accounts, receipts foundation, RLS and private storage.
-- Money is always integer minor units (bigint); quantities are exact numeric.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles & settings (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 60),
  country      text check (country ~ '^[A-Z]{2}$'),
  city         text check (char_length(city) between 1 and 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.user_settings (
  user_id              uuid primary key references auth.users (id) on delete cascade,
  language             text not null default 'en' check (language in ('en', 'bg')),
  currency             text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  theme                text not null default 'system' check (theme in ('system', 'light', 'dark')),
  monthly_budget_minor bigint check (monthly_budget_minor >= 0),
  setup_completed      boolean not null default false,
  updated_at           timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger user_settings_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();

-- Create empty profile/settings rows for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lang text := new.raw_user_meta_data ->> 'language';
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  insert into public.user_settings (user_id, language)
  values (new.id, case when lang in ('en', 'bg') then lang else 'en' end)
  on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Categories & merchants
-- (owner_id, id) is unique so children can use composite FKs that make
-- cross-user references impossible at the database level.
-- ---------------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  icon       text check (char_length(icon) <= 40),
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  unique (owner_id, name)
);

create table public.merchants (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  address    text check (char_length(address) <= 300),
  country    text check (country ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);

-- ---------------------------------------------------------------------------
-- Receipts
-- currency + *_minor store the ORIGINAL receipt values (e.g. historical BGN);
-- conversion (1 EUR = 1.95583 BGN) happens at read time, never in place.
-- ---------------------------------------------------------------------------
create table public.receipts (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  merchant_id    uuid,
  category_id    uuid,
  purchased_at   timestamptz not null,
  currency       text not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint check (subtotal_minor >= 0),
  tax_minor      bigint check (tax_minor >= 0),
  discount_minor bigint check (discount_minor >= 0),
  total_minor    bigint not null check (total_minor >= 0),
  status         text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, merchant_id) references public.merchants (owner_id, id) on delete set null (merchant_id),
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete set null (category_id)
);

create trigger receipts_updated_at before update on public.receipts
  for each row execute function public.set_updated_at();

create table public.receipt_files (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receipt_id   uuid not null,
  storage_path text not null unique,
  mime_type    text not null check (mime_type in ('image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf')),
  size_bytes   bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  created_at   timestamptz not null default now(),
  foreign key (owner_id, receipt_id) references public.receipts (owner_id, id) on delete cascade,
  -- Path must be {owner_id}/{receipt_id}/{file}
  check (storage_path like owner_id::text || '/' || receipt_id::text || '/%')
);

create table public.receipt_items (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receipt_id        uuid not null,
  name_original     text not null check (char_length(name_original) between 1 and 300),
  name_normalized   text check (char_length(name_normalized) <= 300),
  quantity          numeric(12, 3) not null default 1 check (quantity > 0),
  unit_price_minor  bigint not null check (unit_price_minor >= 0),
  total_price_minor bigint not null,
  category_id       uuid,
  created_at        timestamptz not null default now(),
  foreign key (owner_id, receipt_id) references public.receipts (owner_id, id) on delete cascade,
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete set null (category_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index receipts_owner_purchased_idx on public.receipts (owner_id, purchased_at desc);
create index receipts_merchant_idx on public.receipts (owner_id, merchant_id) where merchant_id is not null;
create index receipts_category_idx on public.receipts (owner_id, category_id) where category_id is not null;
create index receipt_files_receipt_idx on public.receipt_files (owner_id, receipt_id);
create index receipt_items_receipt_idx on public.receipt_items (owner_id, receipt_id);
create index receipt_items_category_idx on public.receipt_items (owner_id, category_id) where category_id is not null;
create index merchants_owner_name_idx on public.merchants (owner_id, name);

-- ---------------------------------------------------------------------------
-- Row Level Security: every row is visible/editable only by its owner.
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.user_settings enable row level security;
alter table public.categories    enable row level security;
alter table public.merchants     enable row level security;
alter table public.receipts      enable row level security;
alter table public.receipt_files enable row level security;
alter table public.receipt_items enable row level security;

create policy "own profile: select" on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "own profile: insert" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own profile: update" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own settings: select" on public.user_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "own settings: insert" on public.user_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own settings: update" on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own rows" on public.categories for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own rows" on public.merchants for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own rows" on public.receipts for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own rows" on public.receipt_files for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own rows" on public.receipt_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Anonymous users get nothing.
revoke all on public.profiles, public.user_settings, public.categories, public.merchants,
  public.receipts, public.receipt_files, public.receipt_items from anon;

-- ---------------------------------------------------------------------------
-- Private storage for receipt images: {user_id}/{receipt_id}/{file_id}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 20971520,
        array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "receipts bucket: own select" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts bucket: own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts bucket: own update" on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts bucket: own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
