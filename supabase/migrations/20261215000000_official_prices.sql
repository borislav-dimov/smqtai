-- Official daily shop prices from kolkostruva.bg (КЗП open data), loaded every night by
-- .github/workflows/prices.yml through scripts/prices/load.sql. The same for every user, so any
-- signed-in user may read them; only the loader (database owner) writes.

-- One shop of a chain. chain_id is the company's ЕИК from the file name; town is the ЕКАТТЕ code.
create table public.price_stores (
  id        bigint generated always as identity primary key,
  chain_id  text not null check (chain_id ~ '^\d{9,13}$'),
  chain     text not null check (char_length(chain) between 1 and 200),
  town      text not null check (char_length(town) <= 10),
  name      text not null check (char_length(name) between 1 and 300),
  -- Filled in later from the address in `name`.
  lat       double precision check (lat between -90 and 90),
  lng       double precision check (lng between -180 and 180),
  last_seen date not null,
  unique (chain_id, town, name)
);

-- A product as one chain names it; code is the chain's own product code.
create table public.price_products (
  id        bigint generated always as identity primary key,
  chain_id  text not null check (chain_id ~ '^\d{9,13}$'),
  code      text not null check (char_length(code) between 1 and 100),
  name      text not null check (char_length(name) between 1 and 300),
  -- Product group 1-101 of the КЗП consumer basket.
  category  int check (category between 1 and 101),
  last_seen date not null,
  unique (chain_id, code)
);

-- Euro cents in each shop on the newest loaded day; earlier days are replaced, not kept.
create table public.store_prices (
  store_id    bigint not null references public.price_stores (id) on delete cascade,
  product_id  bigint not null references public.price_products (id) on delete cascade,
  price_minor bigint not null check (price_minor > 0),
  promo_minor bigint check (promo_minor > 0 and promo_minor < price_minor),
  primary key (store_id, product_id)
);
create index store_prices_product_idx on public.store_prices (product_id);

-- Which day the prices are from, so the app can say how fresh they are.
create table public.price_updates (
  day       date primary key,
  prices    int not null,
  loaded_at timestamptz not null default now()
);

alter table public.price_stores   enable row level security;
alter table public.price_products enable row level security;
alter table public.store_prices   enable row level security;
alter table public.price_updates  enable row level security;
create policy "signed in can read" on public.price_stores   for select to authenticated using (true);
create policy "signed in can read" on public.price_products for select to authenticated using (true);
create policy "signed in can read" on public.store_prices   for select to authenticated using (true);
create policy "signed in can read" on public.price_updates  for select to authenticated using (true);

revoke all on public.price_stores, public.price_products, public.store_prices, public.price_updates from anon, authenticated;
grant select on public.price_stores, public.price_products, public.store_prices, public.price_updates to authenticated;
