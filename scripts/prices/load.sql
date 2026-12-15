-- Loads clean.csv (from clean.mjs) into the official price tables in one transaction:
-- the app keeps seeing the previous day until the new one is complete.
-- Usage: psql "$SUPABASE_DB_URL" -v day=2026-12-14 -f scripts/prices/load.sql
\set ON_ERROR_STOP on
begin;
-- A million rows can take longer than a connection's default time limit.
set local statement_timeout = 0;
create temp table staging (
  chain_id text, chain text, town text, store text, code text, name text, category int, price_minor bigint, promo_minor bigint
) on commit drop;
\copy staging from 'clean.csv' with (format csv)

insert into public.price_stores (chain_id, chain, town, name, last_seen)
select distinct on (chain_id, town, store) chain_id, chain, town, store, :'day'::date from staging order by chain_id, town, store
on conflict (chain_id, town, name) do update set chain = excluded.chain, last_seen = excluded.last_seen;

insert into public.price_products (chain_id, code, name, category, last_seen)
select distinct on (chain_id, code) chain_id, code, name, category, :'day'::date from staging order by chain_id, code, category nulls last
on conflict (chain_id, code) do update set name = excluded.name, category = excluded.category, last_seen = excluded.last_seen;

truncate public.store_prices;
-- A product listed twice in one shop keeps its lowest price.
insert into public.store_prices (store_id, product_id, price_minor, promo_minor)
select distinct on (s.id, p.id) s.id, p.id, x.price_minor, x.promo_minor
from staging x
join public.price_stores s on s.chain_id = x.chain_id and s.town = x.town and s.name = x.store
join public.price_products p on p.chain_id = x.chain_id and p.code = x.code
order by s.id, p.id, x.price_minor;

-- Shops and products missing for a month are gone.
delete from public.price_products where last_seen < :'day'::date - 30;
delete from public.price_stores where last_seen < :'day'::date - 30;

insert into public.price_updates (day, prices) select :'day'::date, count(*) from public.store_prices
on conflict (day) do update set prices = excluded.prices, loaded_at = now();
commit;
